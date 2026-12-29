import type { ReactNode } from 'react';
import { snippetsFor, wixProblem, wordpressCleanup, type Platform, type Snippet } from '../install';

const platforms: Array<[Platform, string]> = [
  ['wordpress', 'WordPress'], ['shopify', 'Shopify'], ['squarespace', 'Squarespace'], ['wix', 'Wix'], ['other', 'Another site'],
];

type Copy = (text: string) => void;

/** How to put the schema on a site, and take the old one off. */
export function Install({ json, fixes, platform, onPlatform, onCopy, onChecks }: {
  json: string;
  fixes: number;
  platform: Platform;
  onPlatform: (platform: Platform) => void;
  onCopy: Copy;
  onChecks: () => void;
}) {
  const snippets = snippetsFor(platform, json);
  const problem = platform === 'wix' ? wixProblem(snippets) : undefined;
  return (
    <div className="install">
      {/* Without a homepage address, the parts of the schema have nothing to be named after. */}
      {json.includes('"#website"') && <p className="warning">Add your homepage address before you copy the schema.</p>}
      {fixes > 0 && (
        <p>
          <button type="button" className="link" onClick={onChecks}>{fixes === 1 ? '1 check needs' : `${fixes} checks need`} fixing</button>{' '}
          before you add this to your site.
        </p>
      )}
      <fieldset>
        <legend>What is your site built with?</legend>
        <div className="platforms">
          {platforms.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="platform" checked={platform === value} onChange={() => onPlatform(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {guides[platform]({ snippets, problem, onCopy })}
      <h2>Check it worked</h2>
      <ol>
        <li>Open your live homepage, choose <b>View page source</b> and search for <code>ld+json</code>. You should find your new schema, and not the old one.</li>
        <li>
          Test the homepage’s address with <Out href="https://search.google.com/test/rich-results">Google’s Rich Results Test</Out> and
          the <Out href="https://validator.schema.org/">Schema.org validator</Out>.
        </li>
        <li>When your details change, update your answers here, then replace the schema on your site.</li>
      </ol>
    </div>
  );
}

type Guide = (props: { snippets: Snippet[]; problem?: string; onCopy: Copy }) => ReactNode;

const guides: Record<Platform, Guide> = {
  wordpress: ({ snippets, onCopy }) => (
    <>
      <h2>Add the new schema</h2>
      <p>These steps use the free <Out href="https://wordpress.org/plugins/insert-headers-and-footers/">WPCode</Out> plugin, so a theme update can’t remove your schema.</p>
      <ol>
        <li>Install and activate WPCode, then go to <b>Code Snippets</b> and <b>Add Snippet</b>.</li>
        <li>Choose <b>Add Your Custom Code</b>, then <b>HTML Snippet</b>. <CopyButton onClick={() => onCopy(snippets[0].code)}>Copy the schema</CopyButton> and paste it in.</li>
        <li>Under <b>Insertion</b>, leave the location as <b>Site Wide Header</b>.</li>
        <li>Under <b>Smart Conditional Logic</b>, turn on <b>Enable Logic</b> and show the snippet when <b>Type of page</b> is <b>Homepage</b>.</li>
        <li>Switch the snippet to <b>Active</b> and save it.</li>
      </ol>
      <h2>Remove the old schema</h2>
      <p>Yoast SEO and Rank Math add their own. This turns it off on the homepage and leaves your other pages alone.</p>
      <ol>
        <li>Add another custom snippet in WPCode, this time a <b>PHP Snippet</b>.</li>
        <li>
          <CopyButton onClick={() => onCopy(wordpressCleanup)}>Copy this code</CopyButton>, paste it in, then activate and save it.
          <pre tabIndex={0} aria-label="PHP code">{wordpressCleanup}</pre>
        </li>
        <li>If you use another SEO plugin, look for schema or structured data in its settings.</li>
        <li>Clear your cache if you use a caching plugin.</li>
      </ol>
    </>
  ),
  shopify: ({ snippets, onCopy }) => (
    <>
      <h2>Add the new schema</h2>
      <ol>
        <li>Go to <b>Online Store</b>, open the <b>⋯</b> menu beside your theme and choose <b>Duplicate</b>, so you have a backup.</li>
        <li>Open the same menu on your live theme and choose <b>Edit code</b>.</li>
        <li>Open <code>theme.liquid</code> in the <code>layout</code> folder and find <code>{'</head>'}</code>.</li>
        <li>
          <CopyButton onClick={() => onCopy(snippets[0].code)}>Copy the schema for Shopify</CopyButton> and paste it just above that line. It includes
          a condition that keeps it to the homepage.
        </li>
        <li>Save the file.</li>
      </ol>
      <h2>Remove the old schema</h2>
      <p>Many themes, including Dawn, describe your shop already.</p>
      <ol>
        <li>In the code editor, open <code>header.liquid</code> in the <code>sections</code> folder and search for <code>ld+json</code>.</li>
        <li>
          Delete the blocks that contain <code>"Organization"</code> and <code>"WebSite"</code>, each from <code>{'<script'}</code> to <code>{'</script>'}</code>.
          If a block sits between <code>{'{% if %}'}</code> and <code>{'{% endif %}'}</code>, delete those two lines as well.
        </li>
        <li>Leave any <code>"Product"</code> schema where it is. Shopping results rely on it.</li>
        <li>If you use an SEO app, turn off its organisation schema too.</li>
      </ol>
    </>
  ),
  squarespace: ({ snippets, onCopy }) => (
    <>
      <h2>Add the new schema</h2>
      <p>You need a plan that includes code injection: Core, Plus, Advanced or some older plans.</p>
      <ol>
        <li>In the <b>Pages</b> panel, hover over your homepage and click the gear icon.</li>
        <li>Click <b>Advanced</b> and find <b>Page Header Code Injection</b>.</li>
        <li><CopyButton onClick={() => onCopy(snippets[0].code)}>Copy the schema</CopyButton>, paste it in and save.</li>
      </ol>
      <h2>Deal with the old schema</h2>
      <ol>
        <li>Delete any schema that you added yourself, in the same place or in the site-wide <b>Code Injection</b> panel.</li>
        <li>Squarespace also writes some of its own, which can’t be removed. Make sure the name, address, phone number and opening hours in your site’s <b>Business Information</b> match your answers here.</li>
      </ol>
    </>
  ),
  wix: ({ snippets, problem, onCopy }) => (
    <>
      <h2>Add the new schema</h2>
      <p>Wix takes one main type at a time, so your schema is split into {snippets.length} markups.</p>
      {problem && <p className="warning">{problem}</p>}
      <ol>
        <li>In the editor, open <b>Pages &amp; Menu</b>, or <b>Pages</b> in Wix Studio.</li>
        <li>Click <b>More Actions</b> beside your homepage, then <b>SEO Basics</b>.</li>
        <li>Open the <b>Advanced SEO</b> tab, then <b>Structured Data Markup</b>.</li>
        <li>
          For each markup below, click <b>Add New Markup</b>, paste it in and click <b>Apply</b>.
          <span className="copies">
            {snippets.map(({ label, code }, i) => (
              <CopyButton key={i} disabled={Boolean(problem)} onClick={() => onCopy(code)}>Copy {label}</CopyButton>
            ))}
          </span>
        </li>
        <li>Publish your site.</li>
      </ol>
      <h2>Remove the old schema</h2>
      <ol>
        <li>In <b>Structured Data Markup</b>, open <b>More Actions</b> beside <b>Local business</b> and choose <b>Exclude from page</b>. It’s only there if Wix has your business name and location.</li>
        <li>Delete any older markups that describe your organisation or website.</li>
      </ol>
    </>
  ),
  other: ({ snippets, onCopy }) => (
    <>
      <h2>Add the new schema</h2>
      <ol>
        <li>Open the HTML file or template for your homepage. If someone else looks after the site, send them these steps with the schema.</li>
        <li><CopyButton onClick={() => onCopy(snippets[0].code)}>Copy the schema</CopyButton> and paste it just above <code>{'</head>'}</code>.</li>
        <li>If every page shares that template, make sure the schema only appears on the homepage.</li>
        <li>Publish the change.</li>
      </ol>
      <h2>Remove the old schema</h2>
      <ol>
        <li>Search the same file for <code>ld+json</code>.</li>
        <li>Delete older blocks that describe your organisation, website or homepage. Leave any about other things, such as breadcrumbs or products.</li>
        <li>If the old schema is on the live page but not in the file, a plugin or tag manager is adding it. Turn it off there.</li>
      </ol>
    </>
  ),
};

function CopyButton({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="copy" disabled={disabled} onClick={onClick}>{children}</button>;
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}
