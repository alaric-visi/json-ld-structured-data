export type Option = { value: string; label: string };
export type OptionGroup = { label: string; options: Option[] };

const types = (label: string, entries: Record<string, string>): OptionGroup => ({
  label,
  options: Object.entries(entries).map(([value, name]) => ({ value, label: name })),
});

/** Organization types with no public premises implied. */
const generalTypes: OptionGroup[] = [
  types('General', {
    Organization: 'Organisation (general)',
    Corporation: 'Corporation (publicly traded)',
    OnlineStore: 'Online shop',
    OnlineBusiness: 'Online business',
    NGO: 'Charity or NGO',
    Cooperative: 'Co-operative',
    Consortium: 'Consortium',
    ResearchOrganization: 'Research organisation',
    GovernmentOrganization: 'Government organisation',
    PoliticalParty: 'Political party',
    WorkersUnion: 'Trade union',
  }),
  types('Education', {
    EducationalOrganization: 'Educational organisation',
    Preschool: 'Nursery or pre-school',
    ElementarySchool: 'Primary school',
    HighSchool: 'Secondary or high school',
    CollegeOrUniversity: 'College or university',
  }),
  types('Media, arts and sport', {
    NewsMediaOrganization: 'News publisher',
    PerformingGroup: 'Performing group',
    MusicGroup: 'Band or music group',
    TheaterGroup: 'Theatre company',
    SportsOrganization: 'Sports organisation',
    SportsTeam: 'Sports team',
  }),
  types('Transport and health bodies', {
    Airline: 'Airline',
    MedicalOrganization: 'Medical organisation',
    VeterinaryCare: 'Veterinary practice',
  }),
];

/** Every type here descends from schema.org/LocalBusiness. */
const localTypes: OptionGroup[] = [
  types('Local business: general', {
    LocalBusiness: 'Local business (general)',
    ChildCare: 'Childcare',
    DryCleaningOrLaundry: 'Dry cleaner or laundry',
    SelfStorage: 'Self storage',
    EmploymentAgency: 'Employment agency',
    TravelAgency: 'Travel agency',
    RealEstateAgent: 'Estate agent',
  }),
  types('Local business: professional and financial', {
    AccountingService: 'Accountant',
    Attorney: 'Solicitor or attorney',
    LegalService: 'Legal service',
    Notary: 'Notary',
    FinancialService: 'Financial service',
    InsuranceAgency: 'Insurance agency',
    BankOrCreditUnion: 'Bank or credit union',
  }),
  types('Local business: home and trades', {
    GeneralContractor: 'Builder or contractor',
    Electrician: 'Electrician',
    Plumber: 'Plumber',
    HVACBusiness: 'Heating and air conditioning',
    HousePainter: 'Painter and decorator',
    Locksmith: 'Locksmith',
    MovingCompany: 'Removals company',
    RoofingContractor: 'Roofer',
  }),
  types('Local business: health and beauty', {
    Dentist: 'Dentist',
    MedicalClinic: 'Medical clinic',
    Physician: "Doctor's practice",
    Optician: 'Optician',
    Pharmacy: 'Pharmacy',
    BeautySalon: 'Beauty salon',
    HairSalon: 'Hairdresser or barber',
    NailSalon: 'Nail salon',
    DaySpa: 'Day spa',
    HealthClub: 'Health club',
    ExerciseGym: 'Gym',
  }),
  types('Local business: food and drink', {
    Restaurant: 'Restaurant',
    CafeOrCoffeeShop: 'Café or coffee shop',
    BarOrPub: 'Bar or pub',
    Bakery: 'Bakery',
    FastFoodRestaurant: 'Takeaway or fast food',
    IceCreamShop: 'Ice cream shop',
    Brewery: 'Brewery',
    Winery: 'Winery',
  }),
  types('Local business: shops', {
    Store: 'Shop (general)',
    BikeStore: 'Bike shop',
    BookStore: 'Bookshop',
    ClothingStore: 'Clothes shop',
    ConvenienceStore: 'Convenience store',
    ElectronicsStore: 'Electronics shop',
    Florist: 'Florist',
    FurnitureStore: 'Furniture shop',
    GardenStore: 'Garden centre',
    GroceryStore: 'Grocer or supermarket',
    HardwareStore: 'Hardware shop',
    HomeGoodsStore: 'Homeware shop',
    JewelryStore: 'Jeweller',
    PetStore: 'Pet shop',
    ShoeStore: 'Shoe shop',
    SportingGoodsStore: 'Sports shop',
    ToyStore: 'Toy shop',
  }),
  types('Local business: stays, leisure and motoring', {
    Hotel: 'Hotel',
    BedAndBreakfast: 'Bed and breakfast',
    Hostel: 'Hostel',
    Resort: 'Resort',
    Campground: 'Campsite',
    ArtGallery: 'Art gallery',
    MovieTheater: 'Cinema',
    NightClub: 'Nightclub',
    AmusementPark: 'Amusement park',
    SportsClub: 'Sports club',
    AutoDealer: 'Car dealer',
    AutoRepair: 'Garage or car repair',
    AutoRental: 'Car hire',
    GasStation: 'Petrol station',
  }),
];

export const organizationTypes: OptionGroup[] = [...generalTypes, ...localTypes];

const localTypeNames = new Set(localTypes.flatMap((g) => g.options.map((o) => o.value)));
export const isLocalBusiness = (type: string) => localTypeNames.has(type);

const countryCodes =
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(
    ' ',
  );
const regionNames = new Intl.DisplayNames(['en-GB'], { type: 'region' });
export const countries: Option[] = countryCodes
  .map((value) => ({ value, label: regionNames.of(value) ?? value }))
  .sort((a, b) => a.label.localeCompare(b.label));

export const days: Option[] = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
].map((value) => ({ value, label: value.slice(0, 3) }));

export const personRoles: Option[] = [
  { value: 'founder', label: 'Founder' },
  { value: 'employee', label: 'Works here' },
  { value: 'member', label: 'Board or other member' },
];

export const contactOptions: Option[] = [
  { value: 'TollFree', label: 'Freephone' },
  { value: 'HearingImpairedSupported', label: 'Supports callers with hearing loss' },
];

export const areaTypes: Option[] = [
  { value: 'Country', label: 'Country' },
  { value: 'AdministrativeArea', label: 'Region or county' },
  { value: 'City', label: 'Town or city' },
  { value: 'Place', label: 'Other place' },
];

export const offeringKinds: Option[] = [
  { value: 'Service', label: 'Service' },
  { value: 'OfferCatalog', label: 'Product range' },
];

export const nonprofitStatuses: OptionGroup[] = [
  types('United Kingdom', {
    CharitableIncorporatedOrganization: 'Charitable incorporated organisation (CIO)',
    LimitedByGuaranteeCharity: 'Charity limited by guarantee',
    UKTrust: 'Charitable trust',
    UnincorporatedAssociationCharity: 'Unincorporated association',
  }),
  types('United States', {
    Nonprofit501c3: '501(c)(3) charitable',
    Nonprofit501c4: '501(c)(4) social welfare',
    Nonprofit501c5: '501(c)(5) labour or agricultural',
    Nonprofit501c6: '501(c)(6) business league',
    Nonprofit501c7: '501(c)(7) social club',
  }),
  types('Netherlands', {
    NonprofitANBI: 'ANBI public benefit',
    NonprofitSBBI: 'SBBI social interest',
  }),
];

export const returnCategories: Option[] = [
  { value: 'MerchantReturnFiniteReturnWindow', label: 'Yes, within a set number of days' },
  { value: 'MerchantReturnUnlimitedWindow', label: 'Yes, at any time' },
  { value: 'MerchantReturnNotPermitted', label: 'No, returns are not accepted' },
];

export const returnMethods: Option[] = [
  { value: 'ReturnByMail', label: 'By post' },
  { value: 'ReturnInStore', label: 'In store' },
  { value: 'ReturnAtKiosk', label: 'At a kiosk or drop-off point' },
];

export const returnFees: Option[] = [
  { value: 'FreeReturn', label: 'Returns are free' },
  { value: 'ReturnFeesCustomerResponsibility', label: 'Customer arranges and pays for postage' },
  { value: 'ReturnShippingFees', label: 'We charge a fixed return postage fee' },
];

export const refundTypes: Option[] = [
  { value: 'FullRefund', label: 'Full refund' },
  { value: 'ExchangeRefund', label: 'Exchange' },
  { value: 'StoreCreditRefund', label: 'Store credit' },
];

export const tierBenefits: Option[] = [
  { value: 'TierBenefitLoyaltyPoints', label: 'Earns points' },
  { value: 'TierBenefitLoyaltyPrice', label: 'Member prices' },
];

export const contactTypes = [
  'customer service', 'sales', 'technical support', 'billing support', 'bookings',
  'press', 'careers', 'complaints',
];

export const languageTags = [
  'en-GB', 'en-US', 'en', 'cy', 'ga', 'gd', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'pl', 'sv',
  'da', 'no', 'fi', 'ar', 'hi', 'ur', 'pa', 'bn', 'zh', 'ja', 'ko', 'tr', 'uk',
];

export const currencies = ['GBP', 'EUR', 'USD', 'AUD', 'CAD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'JPY', 'INR'];

export const paymentMethods = ['Cash', 'Credit card', 'Debit card', 'Apple Pay', 'Google Pay', 'PayPal', 'Bank transfer', 'Invoice'];
