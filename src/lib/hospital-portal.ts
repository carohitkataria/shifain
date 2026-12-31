import "server-only";
import { getDb } from "./db";
import { accreditationLabels, type Hospital, type HospitalDoctorLink, type Specialty } from "./catalogue";
import type { PartnerUser } from "./partner-auth";
import type { HospitalGroup } from "./onboarding";

/**
 * What a hospital's own login sees: its group and every branch Shifain holds
 * for it, listed on the site or not. Read-only. A branch that is not listed is
 * shown to its own hospital as "not yet listed" with whatever is on record —
 * never more, and never to anyone else.
 */

export type BranchSummary = {
  id: string;
  name: string;
  city: string;
  state: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  /** On the public site now. */
  listed: boolean;
  beds: number | null;
  yearEstablished: number | null;
  specialties: { code: string; name: Specialty["name"] | null; centreOfExcellence: boolean }[];
  accreditations: string[];
  doctors: number;
  /** Doctors patients can see by name: active and agreed to be listed. */
  doctorsListed: number;
  logoId: string | null;
  coverId: string | null;
  gallery: number;
};

export type HospitalPortal = {
  group: HospitalGroup | null;
  branches: BranchSummary[];
};

/** The hospitals this login covers: its whole group when it has one, else its one hospital. */
async function hospitalsFor(user: Pick<PartnerUser, "groupId" | "hospitalId">): Promise<{ group: HospitalGroup | null; hospitals: Hospital[] }> {
  const db = await getDb();
  if (user.groupId) {
    const [group, hospitals] = await Promise.all([
      db.collection<HospitalGroup>("hospital_groups").findOne({ _id: user.groupId }),
      db.collection<Hospital>("hospitals").find({ groupId: user.groupId }).toArray(),
    ]);
    return { group, hospitals };
  }
  if (user.hospitalId) {
    const hospital = await db.collection<Hospital>("hospitals").findOne({ _id: user.hospitalId });
    return { group: null, hospitals: hospital ? [hospital] : [] };
  }
  return { group: null, hospitals: [] };
}

export async function loadHospitalPortal(user: Pick<PartnerUser, "groupId" | "hospitalId">): Promise<HospitalPortal> {
  const { group, hospitals } = await hospitalsFor(user);
  if (hospitals.length === 0) return { group, branches: [] };

  const db = await getDb();
  const ids = hospitals.map((hospital) => hospital._id);
  const [specialties, specialtyRows, links] = await Promise.all([
    db.collection<Specialty>("specialties").find({}).toArray(),
    db
      .collection<{ hospitalId: string; specialtyCode: string; isCentreOfExcellence?: boolean }>("hospital_specialty_map")
      .find({ hospitalId: { $in: ids } })
      .toArray(),
    db.collection<HospitalDoctorLink>("hospital_doctor_map").find({ hospitalId: { $in: ids }, stale: { $ne: true } } as never).toArray(),
  ]);
  const doctorIds = [...new Set(links.map((link) => link.doctorId))];
  const listedDoctors = new Set(
    doctorIds.length
      ? (
          await db
            .collection<{ _id: string }>("doctors")
            .find({ _id: { $in: doctorIds }, consentToList: true, "publication.state": "published" } as never, { projection: { _id: 1 } })
            .toArray()
        ).map((doctor) => doctor._id)
      : [],
  );
  const specialtyName = new Map(specialties.map((item) => [item._id, item.name]));

  const branches = hospitals.map((hospital): BranchSummary => {
    const coe = new Set(specialtyRows.filter((row) => row.hospitalId === hospital._id && row.isCentreOfExcellence).map((row) => row.specialtyCode));
    const mine = links.filter((link) => link.hospitalId === hospital._id);
    const listed = hospital.publication?.state === "published";
    return {
      id: hospital._id,
      name: hospital.name,
      city: hospital.city,
      state: hospital.state ?? null,
      address: hospital.address ?? null,
      phone: hospital.phone ?? null,
      website: hospital.officialWebsite ?? null,
      listed,
      beds: hospital.beds ?? null,
      yearEstablished: hospital.yearEstablished ?? null,
      specialties: (hospital.specialtyCodes ?? []).map((code) => ({ code, name: specialtyName.get(code) ?? null, centreOfExcellence: coe.has(code) })),
      accreditations: accreditationLabels(hospital),
      doctors: mine.length,
      doctorsListed: mine.filter((link) => listedDoctors.has(link.doctorId)).length,
      // Pictures are served to the public only for a listed hospital.
      logoId: listed ? (hospital.media?.logoId ?? null) : null,
      coverId: listed ? (hospital.media?.coverId ?? null) : null,
      gallery: hospital.media?.galleryIds?.length ?? 0,
    };
  });

  // Listed first, then by city and name.
  branches.sort((a, b) => Number(b.listed) - Number(a.listed) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
  return { group, branches };
}
