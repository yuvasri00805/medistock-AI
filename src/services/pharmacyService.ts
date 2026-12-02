import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Medicine,
  MedicineInput,
  PharmacyOwner,
  ReorderRequest,
  SaleRecord,
  StockMovement,
} from '../types/pharmacy';
import {
  calculateSuggestedReorderQty,
  isExpiredMedicine,
  sanitizeBarcode,
  sanitizeBatch,
  timestampToMillis,
} from '../utils/inventoryLogic';

export async function fetchPharmacyOwnerProfile(uid: string): Promise<PharmacyOwner | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as PharmacyOwner;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertPharmacyOwnerProfile(
  uid: string,
  data: Omit<PharmacyOwner, 'uid' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    if (isNew) {
      await setDoc(ref, {
        uid,
        pharmacyName: data.pharmacyName.trim().slice(0, 120),
        ownerName: data.ownerName.trim().slice(0, 100),
        email: data.email.trim().slice(0, 160),
        phone: (data.phone ?? '').trim().slice(0, 40),
        licenseNumber: (data.licenseNumber ?? '').trim().slice(0, 64),
        defaultSupplierName: (data.defaultSupplierName ?? '').trim().slice(0, 120),
        defaultSupplierContact: (data.defaultSupplierContact ?? '').trim().slice(0, 160),
        expiryAlertDays: Math.min(365, Math.max(1, Math.round(data.expiryAlertDays || 30))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          pharmacyName: data.pharmacyName.trim().slice(0, 120),
          ownerName: data.ownerName.trim().slice(0, 100),
          email: data.email.trim().slice(0, 160),
          phone: (data.phone ?? '').trim().slice(0, 40),
          licenseNumber: (data.licenseNumber ?? '').trim().slice(0, 64),
          defaultSupplierName: (data.defaultSupplierName ?? '').trim().slice(0, 120),
          defaultSupplierContact: (data.defaultSupplierContact ?? '').trim().slice(0, 160),
          expiryAlertDays: Math.min(365, Math.max(1, Math.round(data.expiryAlertDays || 30))),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMedicines(
  ownerId: string,
  onData: (items: Medicine[]) => void
): Unsubscribe {
  const path = 'medicines';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Medicine);
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeSales(
  ownerId: string,
  onData: (items: SaleRecord[]) => void
): Unsubscribe {
  const path = 'sales';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as SaleRecord);
      items.sort((a, b) => timestampToMillis(b.soldAt) - timestampToMillis(a.soldAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeOrders(
  ownerId: string,
  onData: (items: ReorderRequest[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as ReorderRequest);
      items.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeStockMovements(
  ownerId: string,
  onData: (items: StockMovement[]) => void
): Unsubscribe {
  const path = 'stock_movements';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as StockMovement);
      items.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function addMedicineBatch(
  ownerId: string,
  input: MedicineInput,
  sales: SaleRecord[]
): Promise<string> {
  const medRef = doc(collection(db, 'medicines'));
  const movRef = doc(collection(db, 'stock_movements'));
  const barcode = sanitizeBarcode(input.barcode);
  const batchNumber = sanitizeBatch(input.batchNumber);
  const name = input.name.trim().slice(0, 140);
  const activeIngredient = (input.activeIngredient ?? '').trim().slice(0, 140);
  const category = input.category.trim().slice(0, 80);
  const supplierName = input.supplierName.trim().slice(0, 120);
  const supplierContact = input.supplierContact.trim().slice(0, 160);

  try {
    const batch = writeBatch(db);
    batch.set(medRef, {
      ownerId,
      name,
      activeIngredient,
      category,
      barcode,
      batchNumber,
      mfgDate: input.mfgDate,
      expiryDate: input.expiryDate,
      quantity: Math.round(input.quantity),
      minStockLevel: Math.round(input.minStockLevel),
      unitPrice: Number(input.unitPrice.toFixed(2)),
      supplierName,
      supplierContact,
      sourceType: input.sourceType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(movRef, {
      ownerId,
      medicineId: medRef.id,
      medicineName: name,
      batchNumber,
      type: 'intake',
      quantityDelta: Math.round(input.quantity),
      previousQuantity: 0,
      newQuantity: Math.round(input.quantity),
      note: `Initial intake (${input.sourceType.replace(/_/g, ' ')})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    // If added already below minimum stock threshold, queue approval-gated reorder request
    if (input.quantity <= input.minStockLevel) {
      const orderRef = doc(collection(db, 'orders'));
      const suggestedQty = calculateSuggestedReorderQty(
        { id: medRef.id, quantity: input.quantity, minStockLevel: input.minStockLevel },
        sales
      );
      await setDoc(orderRef, {
        ownerId,
        medicineId: medRef.id,
        medicineName: name,
        batchNumber,
        currentStock: Math.round(input.quantity),
        minStockLevel: Math.round(input.minStockLevel),
        suggestedQuantity: suggestedQty,
        orderedQuantity: suggestedQty,
        unitPrice: Number(input.unitPrice.toFixed(2)),
        estimatedCost: Number((suggestedQty * input.unitPrice).toFixed(2)),
        supplierName,
        supplierContact,
        status: 'pending_approval',
        aiReason: `Stock (${input.quantity} units) is at or below minimum threshold (${input.minStockLevel}).`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return medRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `medicines/${medRef.id}`);
  }
}

export async function updateMedicineBatch(
  ownerId: string,
  medicine: Medicine,
  input: MedicineInput,
  existingOrders: ReorderRequest[],
  sales: SaleRecord[]
): Promise<void> {
  const medRef = doc(db, 'medicines', medicine.id);
  const barcode = sanitizeBarcode(input.barcode);
  const batchNumber = sanitizeBatch(input.batchNumber);
  const name = input.name.trim().slice(0, 140);
  const activeIngredient = (input.activeIngredient ?? '').trim().slice(0, 140);
  const category = input.category.trim().slice(0, 80);
  const supplierName = input.supplierName.trim().slice(0, 120);
  const supplierContact = input.supplierContact.trim().slice(0, 160);
  const newQty = Math.round(input.quantity);

  try {
    const batch = writeBatch(db);
    batch.update(medRef, {
      name,
      activeIngredient,
      category,
      barcode,
      batchNumber,
      mfgDate: input.mfgDate,
      expiryDate: input.expiryDate,
      quantity: newQty,
      minStockLevel: Math.round(input.minStockLevel),
      unitPrice: Number(input.unitPrice.toFixed(2)),
      supplierName,
      supplierContact,
      sourceType: input.sourceType,
      updatedAt: serverTimestamp(),
    });

    if (newQty !== medicine.quantity) {
      const movRef = doc(collection(db, 'stock_movements'));
      batch.set(movRef, {
        ownerId,
        medicineId: medicine.id,
        medicineName: name,
        batchNumber,
        type: 'adjustment',
        quantityDelta: newQty - medicine.quantity,
        previousQuantity: medicine.quantity,
        newQuantity: newQty,
        note: 'Manual inventory edit',
        createdAt: serverTimestamp(),
      });
    }

    const hasActiveOrder = existingOrders.some(
      (o) =>
        o.medicineId === medicine.id &&
        (o.status === 'pending_approval' || o.status === 'ordered')
    );

    if (newQty <= input.minStockLevel && !hasActiveOrder) {
      const orderRef = doc(collection(db, 'orders'));
      const suggestedQty = calculateSuggestedReorderQty(
        { id: medicine.id, quantity: newQty, minStockLevel: input.minStockLevel },
        sales
      );
      batch.set(orderRef, {
        ownerId,
        medicineId: medicine.id,
        medicineName: name,
        batchNumber,
        currentStock: newQty,
        minStockLevel: Math.round(input.minStockLevel),
        suggestedQuantity: suggestedQty,
        orderedQuantity: suggestedQty,
        unitPrice: Number(input.unitPrice.toFixed(2)),
        estimatedCost: Number((suggestedQty * input.unitPrice).toFixed(2)),
        supplierName,
        supplierContact,
        status: 'pending_approval',
        aiReason: `Stock (${newQty} units) reached minimum stock threshold (${input.minStockLevel}).`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `medicines/${medicine.id}`);
  }
}

export async function deleteMedicineBatch(medicineId: string): Promise<void> {
  const path = `medicines/${medicineId}`;
  try {
    await deleteDoc(doc(db, 'medicines', medicineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function dispenseMedicineSale(
  ownerId: string,
  medicine: Medicine,
  quantitySold: number,
  customerNote: string,
  existingOrders: ReorderRequest[],
  salesHistory: SaleRecord[]
): Promise<{ newQuantity: number; reorderCreated: boolean }> {
  if (isExpiredMedicine(medicine)) {
    throw new Error(`Dispensing blocked: ${medicine.name} (Batch ${medicine.batchNumber}) is expired.`);
  }
  if (!Number.isInteger(quantitySold) || quantitySold <= 0) {
    throw new Error('Quantity sold must be a positive whole number.');
  }

  const medRef = doc(db, 'medicines', medicine.id);
  const saleRef = doc(collection(db, 'sales'));
  const movRef = doc(collection(db, 'stock_movements'));

  let newQuantity = 0;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(medRef);
      if (!snap.exists()) {
        throw new Error('Medicine batch no longer exists.');
      }
      const current = snap.data() as Medicine;
      if (isExpiredMedicine(current)) {
        throw new Error('Dispensing blocked: this batch has expired.');
      }
      if (current.quantity < quantitySold) {
        throw new Error(`Insufficient stock: only ${current.quantity} units available.`);
      }

      newQuantity = current.quantity - quantitySold;
      const totalAmount = Number((quantitySold * current.unitPrice).toFixed(2));

      tx.update(medRef, {
        quantity: newQuantity,
        updatedAt: serverTimestamp(),
      });

      tx.set(saleRef, {
        ownerId,
        medicineId: medicine.id,
        medicineName: current.name,
        batchNumber: current.batchNumber,
        barcode: current.barcode,
        quantitySold,
        unitPrice: current.unitPrice,
        totalAmount,
        customerNote: customerNote.trim().slice(0, 200),
        soldAt: serverTimestamp(),
      });

      tx.set(movRef, {
        ownerId,
        medicineId: medicine.id,
        medicineName: current.name,
        batchNumber: current.batchNumber,
        type: 'sale',
        quantityDelta: -quantitySold,
        previousQuantity: current.quantity,
        newQuantity,
        note: customerNote.trim() ? `Sale: ${customerNote.trim().slice(0, 180)}` : 'Counter sale dispensed',
        createdAt: serverTimestamp(),
      });
    });

    let reorderCreated = false;
    const hasActiveOrder = existingOrders.some(
      (o) =>
        o.medicineId === medicine.id &&
        (o.status === 'pending_approval' || o.status === 'ordered')
    );

    if (newQuantity <= medicine.minStockLevel && !hasActiveOrder) {
      const orderRef = doc(collection(db, 'orders'));
      const suggestedQty = calculateSuggestedReorderQty(
        { id: medicine.id, quantity: newQuantity, minStockLevel: medicine.minStockLevel },
        salesHistory
      );
      await setDoc(orderRef, {
        ownerId,
        medicineId: medicine.id,
        medicineName: medicine.name,
        batchNumber: medicine.batchNumber,
        currentStock: newQuantity,
        minStockLevel: medicine.minStockLevel,
        suggestedQuantity: suggestedQty,
        orderedQuantity: suggestedQty,
        unitPrice: medicine.unitPrice,
        estimatedCost: Number((suggestedQty * medicine.unitPrice).toFixed(2)),
        supplierName: medicine.supplierName,
        supplierContact: medicine.supplierContact,
        status: 'pending_approval',
        aiReason: `${medicine.name} stock dropped to ${newQuantity} units (minimum: ${medicine.minStockLevel}).`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      reorderCreated = true;
    }

    return { newQuantity, reorderCreated };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('blocked') || error.message.includes('Insufficient'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `medicines/${medicine.id}`);
  }
}

export async function createManualReorderRequest(
  ownerId: string,
  medicine: Medicine,
  suggestedQty: number,
  aiReason: string
): Promise<void> {
  const orderRef = doc(collection(db, 'orders'));
  const qty = Math.max(1, Math.round(suggestedQty));
  try {
    await setDoc(orderRef, {
      ownerId,
      medicineId: medicine.id,
      medicineName: medicine.name,
      batchNumber: medicine.batchNumber,
      currentStock: medicine.quantity,
      minStockLevel: medicine.minStockLevel,
      suggestedQuantity: qty,
      orderedQuantity: qty,
      unitPrice: medicine.unitPrice,
      estimatedCost: Number((qty * medicine.unitPrice).toFixed(2)),
      supplierName: medicine.supplierName,
      supplierContact: medicine.supplierContact,
      status: 'pending_approval',
      aiReason: aiReason.slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderRef.id}`);
  }
}

export async function approveReorderRequest(
  order: ReorderRequest,
  finalQuantity: number
): Promise<void> {
  const orderRef = doc(db, 'orders', order.id);
  const qty = Math.max(1, Math.round(finalQuantity));
  try {
    await setDoc(
      orderRef,
      {
        status: 'ordered',
        orderedQuantity: qty,
        estimatedCost: Number((qty * order.unitPrice).toFixed(2)),
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function rejectReorderRequest(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await setDoc(
      orderRef,
      {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function markOrderDelivered(
  ownerId: string,
  order: ReorderRequest
): Promise<void> {
  const orderRef = doc(db, 'orders', order.id);
  const medRef = doc(db, 'medicines', order.medicineId);
  const movRef = doc(collection(db, 'stock_movements'));

  try {
    await runTransaction(db, async (tx) => {
      const medSnap = await tx.get(medRef);
      if (!medSnap.exists()) {
        throw new Error('Target medicine batch not found for delivery restock.');
      }
      const medData = medSnap.data() as Medicine;
      const newQuantity = medData.quantity + order.orderedQuantity;

      tx.update(orderRef, {
        status: 'delivered',
        deliveredAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(medRef, {
        quantity: newQuantity,
        updatedAt: serverTimestamp(),
      });

      tx.set(movRef, {
        ownerId,
        medicineId: order.medicineId,
        medicineName: order.medicineName,
        batchNumber: order.batchNumber,
        type: 'restock',
        quantityDelta: order.orderedQuantity,
        previousQuantity: medData.quantity,
        newQuantity,
        note: `Supplier order delivered (${order.supplierName})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}
