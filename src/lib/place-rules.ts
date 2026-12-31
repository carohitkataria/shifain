/**
 * How far a patient is from a hospital, as the crow flies, for putting the
 * nearer hospital first. Pure; tested in scripts/test/place.test.mts.
 *
 * Someone in India travels to the hospital's city, so cities are compared.
 * Someone abroad lands at an airport, so the airports are compared: Delhi,
 * Gurgaon and Noida are then equally near. Only the country (and, in India,
 * the city) the patient gave is used, never a device location.
 */
import { COUNTRY_BY_NAME } from "./countries";
import { isIndia } from "./visa-rules";

type Point = readonly [lat: number, lng: number];

/** Other spellings of an Indian city, all compared in one form. */
const CITY_ALIASES: Record<string, string> = {
  gurugram: "gurgaon",
  bengaluru: "bangalore",
  bombay: "mumbai",
  "navi mumbai": "mumbai",
  thane: "mumbai",
  madras: "chennai",
  calcutta: "kolkata",
  "new delhi": "delhi",
  dehli: "delhi",
  cochin: "kochi",
  ernakulam: "kochi",
  secunderabad: "hyderabad",
  "greater noida": "noida",
  baroda: "vadodara",
  trivandrum: "thiruvananthapuram",
  calicut: "kozhikode",
  mysuru: "mysore",
  mangaluru: "mangalore",
  vizag: "visakhapatnam",
  banaras: "varanasi",
  allahabad: "prayagraj",
  pondicherry: "puducherry",
  дели: "delhi",
  "нью-дели": "delhi",
  мумбаи: "mumbai",
  ченнаи: "chennai",
  бангалор: "bangalore",
  гургаон: "gurgaon",
};
const cityKey = (name: string) => {
  const value = name.trim().toLowerCase().replace(/\s+/g, " ");
  return CITY_ALIASES[value] ?? value;
};

/** Indian cities: where our hospitals are, and the larger ones patients come from. */
const CITIES: Record<string, Point> = {
  delhi: [28.61, 77.21], gurgaon: [28.46, 77.03], noida: [28.54, 77.39], faridabad: [28.41, 77.31], ghaziabad: [28.67, 77.45],
  chennai: [13.08, 80.27], bangalore: [12.97, 77.59], mumbai: [19.08, 72.88], hyderabad: [17.39, 78.49], ahmedabad: [23.02, 72.57],
  kolkata: [22.57, 88.36], lucknow: [26.85, 80.95], pune: [18.52, 73.86], jaipur: [26.91, 75.79], amritsar: [31.63, 74.87],
  kochi: [9.93, 76.27], kerala: [9.93, 76.27], surat: [21.17, 72.83], mohali: [30.7, 76.72], chandigarh: [30.73, 76.78],
  ludhiana: [30.9, 75.86], jalandhar: [31.33, 75.58], shimla: [31.1, 77.17], dehradun: [30.32, 78.03], jammu: [32.73, 74.86], srinagar: [34.08, 74.8],
  meerut: [28.98, 77.71], agra: [27.18, 78.01], kanpur: [26.45, 80.33], varanasi: [25.32, 82.97], prayagraj: [25.44, 81.85], bareilly: [28.37, 79.43], gorakhpur: [26.76, 83.37],
  patna: [25.59, 85.14], ranchi: [23.34, 85.31], jamshedpur: [22.8, 86.2], bhubaneswar: [20.3, 85.82], raipur: [21.25, 81.63],
  guwahati: [26.14, 91.74], siliguri: [26.73, 88.4], imphal: [24.82, 93.94], agartala: [23.83, 91.28], shillong: [25.58, 91.89],
  bhopal: [23.26, 77.41], indore: [22.72, 75.86], gwalior: [26.22, 78.18], jabalpur: [23.18, 79.99], nagpur: [21.15, 79.09],
  jodhpur: [26.24, 73.02], udaipur: [24.59, 73.71], kota: [25.21, 75.86], vadodara: [22.31, 73.18], rajkot: [22.3, 70.8],
  nashik: [20.0, 73.79], aurangabad: [19.88, 75.34], goa: [15.49, 73.83], hubli: [15.36, 75.12], mysore: [12.3, 76.64], mangalore: [12.91, 74.86],
  coimbatore: [11.02, 76.96], madurai: [9.93, 78.12], salem: [11.66, 78.15], tiruchirappalli: [10.79, 78.7], vellore: [12.92, 79.13], puducherry: [11.94, 79.81],
  thiruvananthapuram: [8.52, 76.94], kozhikode: [11.26, 75.78], visakhapatnam: [17.69, 83.22], vijayawada: [16.51, 80.65], tirupati: [13.63, 79.42], warangal: [17.97, 79.59],
};

/** Airports in India a patient from abroad lands at, by IATA code. */
const AIRPORTS: Record<string, Point> = {
  DEL: [28.56, 77.1], MAA: [12.99, 80.17], BLR: [13.2, 77.71], BOM: [19.09, 72.87], HYD: [17.24, 78.43], AMD: [23.08, 72.63],
  CCU: [22.65, 88.45], LKO: [26.76, 80.88], PNQ: [18.58, 73.92], JAI: [26.82, 75.81], ATQ: [31.71, 74.8], COK: [10.15, 76.4],
  STV: [21.11, 72.74], IXC: [30.67, 76.79], NAG: [21.09, 79.05], TRV: [8.48, 76.92], CJB: [11.03, 77.04], GOI: [15.38, 73.83],
};
/** The airport for a city, when the hospital's own record names none. */
const CITY_AIRPORT: Record<string, string> = {
  delhi: "DEL", gurgaon: "DEL", noida: "DEL", faridabad: "DEL", ghaziabad: "DEL", chennai: "MAA", bangalore: "BLR", mumbai: "BOM", hyderabad: "HYD",
  ahmedabad: "AMD", kolkata: "CCU", lucknow: "LKO", pune: "PNQ", jaipur: "JAI", amritsar: "ATQ", kochi: "COK", kerala: "COK", surat: "STV", mohali: "IXC", chandigarh: "IXC",
};

/** The main international gateway of each country in countries.ts, by ISO code. */
export const GATEWAYS: Record<string, Point> = {
  AF: [34.53, 69.17], DZ: [36.75, 3.06], AO: [-8.84, 13.23], AM: [40.18, 44.51], AZ: [40.41, 49.87], BH: [26.23, 50.59], BD: [23.81, 90.41], BY: [53.9, 27.57],
  BJ: [6.37, 2.39], BT: [27.47, 89.64], BW: [-24.65, 25.91], BF: [12.37, -1.52], BI: [-3.38, 29.36], CM: [4.05, 9.7], TD: [12.13, 15.06], KM: [-11.7, 43.26],
  CD: [-4.32, 15.31], CI: [5.36, -4.01], DJ: [11.59, 43.15], EG: [30.04, 31.24], ER: [15.32, 38.93], SZ: [-26.31, 31.14], ET: [9.03, 38.74], FJ: [-17.76, 177.44],
  GA: [0.42, 9.47], GM: [13.45, -16.58], GE: [41.72, 44.79], GH: [5.6, -0.19], GN: [9.64, -13.58], GY: [6.8, -58.16], IN: [28.61, 77.21], ID: [-6.21, 106.85],
  IQ: [33.31, 44.37], JO: [31.95, 35.93], KZ: [43.24, 76.89], KE: [-1.29, 36.82], KW: [29.38, 47.99], KG: [42.87, 74.59], LB: [33.89, 35.5], LS: [-29.31, 27.48],
  LR: [6.3, -10.8], LY: [32.89, 13.19], MG: [-18.88, 47.51], MW: [-13.96, 33.79], MY: [3.14, 101.69], MV: [4.18, 73.51], ML: [12.64, -8.0], MR: [18.07, -15.96],
  MU: [-20.16, 57.5], MD: [47.01, 28.86], MN: [47.89, 106.91], MA: [33.57, -7.59], MZ: [-25.97, 32.57], MM: [16.84, 96.17], NA: [-22.56, 17.07], NP: [27.72, 85.32],
  NE: [13.51, 2.13], NG: [6.52, 3.38], OM: [23.59, 58.41], PK: [31.55, 74.34], PG: [-9.44, 147.18], PH: [14.6, 120.98], QA: [25.29, 51.53], RU: [55.76, 37.62],
  RW: [-1.94, 30.06], SA: [24.71, 46.68], SN: [14.72, -17.47], SC: [-4.62, 55.45], SL: [8.47, -13.23], SO: [2.05, 45.32], ZA: [-26.2, 28.05], SS: [4.85, 31.58],
  LK: [6.93, 79.86], SD: [15.5, 32.56], SY: [33.51, 36.28], TJ: [38.56, 68.79], TZ: [-6.79, 39.21], TH: [13.76, 100.5], TG: [6.13, 1.22], TN: [36.81, 10.18],
  TM: [37.96, 58.33], UG: [0.35, 32.58], UA: [50.45, 30.52], AE: [25.2, 55.27], UZ: [41.3, 69.24], VN: [21.03, 105.85], YE: [12.79, 45.02], ZM: [-15.39, 28.32], ZW: [-17.83, 31.05],
};

const RADIUS_KM = 6371;
export function kmBetween([lat1, lng1]: Point, [lat2, lng2]: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * RADIUS_KM * Math.asin(Math.sqrt(h)));
}

export type PlacedHospital = { city: string; lat?: number | null; lng?: number | null; nearestAirportIata?: string | null };

/** Kilometres from the patient to the hospital; null when either place is not known. */
export function distanceTo(hospital: PlacedHospital, patient: { country?: string | null; city?: string | null }): number | null {
  const city = cityKey(hospital.city);
  if (isIndia(patient.country)) {
    const from = CITIES[cityKey(patient.city ?? "")];
    const to = hospital.lat != null && hospital.lng != null ? ([hospital.lat, hospital.lng] as const) : CITIES[city];
    return from && to ? kmBetween(from, to) : null;
  }
  const from = GATEWAYS[COUNTRY_BY_NAME.get(patient.country ?? "")?.code ?? ""];
  const to = AIRPORTS[hospital.nearestAirportIata ?? ""] ?? AIRPORTS[CITY_AIRPORT[city] ?? ""] ?? CITIES[city];
  return from && to ? kmBetween(from, to) : null;
}
