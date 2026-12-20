import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type {
  AppState,
  BatchItem,
  CityId,
  ContaminationTagId,
  InspectionRecord,
  MaterialId,
  NgoItem,
} from "./types";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export interface CloudUserSnapshot {
  city: CityId;
  darkMode: boolean;
  completedGuidanceCount: number;
  savedNgos: string[];
  bookmarkedNews: string[];
  batches: BatchItem[];
  history: InspectionRecord[];
  customNgos: Record<CityId, NgoItem[]>;
}

const VALID_CITIES: CityId[] = ["bengaluru", "san-francisco", "tokyo", "london", "seoul"];
function safeCity(val: unknown): CityId {
  return typeof val === "string" && VALID_CITIES.includes(val as CityId)
    ? (val as CityId)
    : "bengaluru";
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || `id-${Date.now()}`;
}

export async function ensureAndLoadUserCloudData(
  user: User,
  localFallback: AppState
): Promise<CloudUserSnapshot> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, "users", uid);

  let city: CityId = localFallback.city;
  let darkMode = localFallback.darkMode;
  let completedGuidanceCount = localFallback.completedGuidanceCount;
  let savedNgos = localFallback.savedNgos.slice(0, 100);
  let bookmarkedNews = localFallback.bookmarkedNews.slice(0, 100);

  // 1. Load or create private user profile FIRST (required before subcollection creates)
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: (user.displayName || "RECLAIM User").slice(0, 120),
        email: (user.email || "").slice(0, 254),
        city,
        darkMode,
        completedGuidanceCount: Math.max(0, Math.round(completedGuidanceCount)),
        savedNgos: savedNgos.slice(0, 100),
        bookmarkedNews: bookmarkedNews.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      city = safeCity(data.city);
      darkMode = typeof data.darkMode === "boolean" ? data.darkMode : darkMode;
      completedGuidanceCount =
        typeof data.completedGuidanceCount === "number"
          ? data.completedGuidanceCount
          : completedGuidanceCount;
      savedNgos = Array.isArray(data.savedNgos)
        ? data.savedNgos.filter((x): x is string => typeof x === "string").slice(0, 100)
        : [];
      bookmarkedNews = Array.isArray(data.bookmarkedNews)
        ? data.bookmarkedNews.filter((x): x is string => typeof x === "string").slice(0, 100)
        : [];
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // 2. Load batches (scoped to ownerId, bounded)
  const batchesPath = `users/${uid}/batches`;
  let batches: BatchItem[] = [];
  try {
    const bq = query(
      collection(db, "users", uid, "batches"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const bSnap = await getDocs(bq);
    batches = bSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || "Batch"),
        type:
          data.type === "School Project" || data.type === "Individual"
            ? data.type
            : "Collection Centre",
        targetCount: Number(data.targetCount) || 50,
        baselineRate: Number(data.baselineRate) || 25,
        projectCode: String(data.projectCode || ""),
        createdAt:
          data.createdAt && typeof data.createdAt.toMillis === "function"
            ? data.createdAt.toMillis()
            : Date.now(),
        items: [],
        checkedActions: Array.isArray(data.checkedActions)
          ? data.checkedActions.filter((x): x is number => typeof x === "number")
          : [],
      };
    });
    batches.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, batchesPath);
  }

  // 3. Load inspections (scoped to ownerId, bounded)
  const inspectionsPath = `users/${uid}/inspections`;
  let history: InspectionRecord[] = [];
  const itemsByBatch: Record<string, InspectionRecord[]> = {};
  try {
    const iq = query(
      collection(db, "users", uid, "inspections"),
      where("ownerId", "==", uid),
      limit(200)
    );
    const iSnap = await getDocs(iq);
    history = iSnap.docs.map((d) => {
      const data = d.data();
      const rec: InspectionRecord = {
        id: d.id,
        material: String(data.material || "PET") as MaterialId,
        cleanliness: Math.max(0, Math.min(100, Number(data.cleanliness) || 0)),
        confidence: Math.max(0, Math.min(100, Number(data.confidence) || 0)),
        tags: Array.isArray(data.tags)
          ? (data.tags.filter((x): x is string => typeof x === "string") as ContaminationTagId[])
          : [],
        city: safeCity(data.city),
        committed: Boolean(data.committed),
        timestamp: Number(data.timestampMs) || Date.now(),
      };
      if (typeof data.batchId === "string" && data.batchId) {
        if (!itemsByBatch[data.batchId]) itemsByBatch[data.batchId] = [];
        itemsByBatch[data.batchId].push(rec);
      }
      return rec;
    });
    history.sort((a, b) => b.timestamp - a.timestamp);
    Object.values(itemsByBatch).forEach((arr) => arr.sort((a, b) => b.timestamp - a.timestamp));
    batches = batches.map((b) => ({
      ...b,
      items: itemsByBatch[b.id] || [],
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, inspectionsPath);
  }

  // 4. Load custom local drop-offs (scoped to ownerId, bounded)
  const ngosPath = `users/${uid}/customNgos`;
  const customNgos: Record<CityId, NgoItem[]> = {
    bengaluru: [],
    "san-francisco": [],
    tokyo: [],
    london: [],
    seoul: [],
  };
  try {
    const nq = query(
      collection(db, "users", uid, "customNgos"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const nSnap = await getDocs(nq);
    nSnap.docs.forEach((d) => {
      const data = d.data();
      const cid = safeCity(data.cityId);
      customNgos[cid].push({
        id: d.id,
        name: String(data.name || "Local Drop-Off"),
        address: String(data.address || ""),
        cityName: String(data.cityName || ""),
        dist: String(data.dist || "Local"),
        categories: Array.isArray(data.categories)
          ? data.categories.filter((x): x is string => typeof x === "string")
          : ["Recyclables"],
        hours: String(data.hours || "Check locally"),
        accepts: String(data.accepts || ""),
        phone: String(data.phone || "Local entry"),
        rating: "5.0",
        reviews: 1,
        isCustom: true,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ngosPath);
  }

  return {
    city,
    darkMode,
    completedGuidanceCount,
    savedNgos,
    bookmarkedNews,
    batches,
    history,
    customNgos,
  };
}

export async function updateUserProfilePrefs(
  uid: string,
  prefs: Partial<{
    city: CityId;
    darkMode: boolean;
    completedGuidanceCount: number;
    savedNgos: string[];
    bookmarkedNews: string[];
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (prefs.city !== undefined) payload.city = safeCity(prefs.city);
  if (prefs.darkMode !== undefined) payload.darkMode = Boolean(prefs.darkMode);
  if (prefs.completedGuidanceCount !== undefined) {
    payload.completedGuidanceCount = Math.max(
      0,
      Math.min(100000, Math.round(prefs.completedGuidanceCount))
    );
  }
  if (prefs.savedNgos !== undefined) payload.savedNgos = prefs.savedNgos.slice(0, 100);
  if (prefs.bookmarkedNews !== undefined) {
    payload.bookmarkedNews = prefs.bookmarkedNews.slice(0, 100);
  }
  try {
    await updateDoc(doc(db, "users", uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveInspectionToCloud(
  uid: string,
  record: InspectionRecord,
  batchId?: string | null
): Promise<void> {
  const id = sanitizeId(record.id);
  const path = `users/${uid}/inspections/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    material: record.material,
    cleanliness: Math.max(0, Math.min(100, Number(record.cleanliness) || 0)),
    confidence: Math.max(0, Math.min(100, Number(record.confidence) || 0)),
    tags: record.tags.slice(0, 6),
    city: safeCity(record.city),
    committed: Boolean(record.committed),
    timestampMs: Number(record.timestamp) || Date.now(),
    createdAt: serverTimestamp(),
  };
  if (batchId) {
    payload.batchId = sanitizeId(batchId);
  }
  try {
    await setDoc(doc(db, "users", uid, "inspections", id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteInspectionFromCloud(uid: string, recordId: string): Promise<void> {
  const id = sanitizeId(recordId);
  const path = `users/${uid}/inspections/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "inspections", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBatchToCloud(uid: string, batch: BatchItem): Promise<void> {
  const id = sanitizeId(batch.id);
  const path = `users/${uid}/batches/${id}`;
  try {
    await setDoc(doc(db, "users", uid, "batches", id), {
      ownerId: uid,
      name: batch.name.slice(0, 120) || "Untitled Batch",
      type: batch.type,
      targetCount: Math.max(1, Math.min(1000, Number(batch.targetCount) || 50)),
      baselineRate: Math.max(0, Math.min(100, Number(batch.baselineRate) || 25)),
      projectCode: (batch.projectCode || "").slice(0, 32),
      checkedActions: batch.checkedActions.slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBatchActionsInCloud(
  uid: string,
  batchId: string,
  checkedActions: number[]
): Promise<void> {
  const id = sanitizeId(batchId);
  const path = `users/${uid}/batches/${id}`;
  try {
    await updateDoc(doc(db, "users", uid, "batches", id), {
      checkedActions: checkedActions.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCustomNgoToCloud(
  uid: string,
  cityId: CityId,
  ngo: NgoItem
): Promise<void> {
  const id = sanitizeId(ngo.id);
  const path = `users/${uid}/customNgos/${id}`;
  try {
    await setDoc(doc(db, "users", uid, "customNgos", id), {
      ownerId: uid,
      cityId: safeCity(cityId),
      cityName: (ngo.cityName || "Local").slice(0, 120),
      name: ngo.name.slice(0, 120),
      address: ngo.address.slice(0, 300),
      dist: (ngo.dist || "Local").slice(0, 64),
      categories: (ngo.categories || ["Recyclables"]).slice(0, 6),
      hours: (ngo.hours || "Check locally").slice(0, 120),
      accepts: (ngo.accepts || "").slice(0, 400),
      phone: (ngo.phone || "Local entry").slice(0, 100),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
