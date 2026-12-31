/**
 * The company behind Shifain, as registered. One place for these facts: the
 * footer, the about, contact and legal pages and the structured data all read
 * them from here, so they are spelled the same everywhere.
 */
export const COMPANY = {
  brand: "Shifain",
  legalName: "PIEPHI TECHNOLOGIES (OPC) PRIVATE LIMITED",
  cin: "U62011HR2026OPC153950",
  address: {
    street: "17/1 Fazalwas, Near IndusInd Bank, Pachgaon",
    city: "Gurgaon",
    region: "Haryana",
    postalCode: "122413",
    country: "India",
    countryCode: "IN",
  },
  phone: "+91 75030 70727",
  email: "care@shifain.com",
  founder: "CA Rohit Kataria",
  /** Who handles privacy complaints (the grievance contact). */
  privacyContact: { name: "CA Rohit Kataria", email: "care@shifain.com" },
  /** Where a request to delete one's data goes. */
  deletionEmail: "rohit@shifain.com",
  deletionSubject: "Delete my data",
  /** Staff delete by hand within this many days of a request. */
  deletionDays: 90,
  /** The year in the copyright line. */
  copyrightYear: 2026,
  social: {
    instagram: "https://www.instagram.com/shifain_dot_com/",
    linkedin: "https://www.linkedin.com/company/shifain/",
  },
} as const;

/** "17/1 Fazalwas, Near IndusInd Bank, Pachgaon, Gurgaon, Haryana 122413, India" */
export const companyAddress = () => {
  const a = COMPANY.address;
  return `${a.street}, ${a.city}, ${a.region} ${a.postalCode}, ${a.country}`;
};

/** The phone number as a tel: link. */
export const companyTel = () => `tel:${COMPANY.phone.replace(/[^\d+]/g, "")}`;

/** The relationship, in English: what Meta and visitors read in the footer and on the about and contact pages. */
export const brandOwnershipLine = () =>
  `${COMPANY.brand} is a brand owned and operated by ${COMPANY.legalName} (CIN ${COMPANY.cin}). Registered office: ${companyAddress()}. Phone: ${COMPANY.phone}. Email: ${COMPANY.email}.`;

export const copyrightLine = () => `© ${COMPANY.copyrightYear} ${COMPANY.legalName}. All rights reserved.`;
