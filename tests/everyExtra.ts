import { exampleForm } from '../src/example';
import type { FormData } from '../src/model';

/** The example, with answers to the questions that it leaves out. */
export const everyExtra: Partial<FormData> = {
  ...exampleForm,
  faxNumber: '+44 117 496 0001', employees: '18',
  facebook: 'https://facebook.com/x', taxID: '1', leiCode: '529900T8BM49AURSDO55', gln: '1234567890123',
  naics: '455110', tickerSymbol: 'LSE: X', nonprofitStatus: 'UKTrust', iso6523Codes: ['9932:GB1'],
  publishingPrinciples: '/p', correctionsPolicy: '/c', actionableFeedbackPolicy: '/f',
  ownershipFundingInfo: '/o', unnamedSourcesPolicy: '/u', masthead: '/m', missionCoverage: '/mc',
  verificationPolicy: '/v',
};
