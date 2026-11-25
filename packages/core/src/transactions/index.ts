import type { CartSnapshot, PlanSelection, PurchasePlan } from '../domain/types';
import { offerKey } from '../optimizer/orders';
import { originalOffer } from '../optimizer';

export type OperationStatus = 'pending' | 'applied' | 'verified' | 'failed';
export interface Operation {
  id: string;
  lineId: string;
  kind: 'add-substitute' | 'verify-substitute' | 'remove-original' | 'verify-removal';
  selection: PlanSelection;
  status: OperationStatus;
  error?: string;
}
export interface TransactionPlan {
  fingerprint: string;
  operations: Operation[];
  externalShoppingList: PlanSelection[];
  recovery: 'assisted';
}
export interface TransactionAuthorization {
  confirmed: boolean;
  authorizedFingerprint: string;
  currentFingerprint: string;
  /** La autorización ordinaria de sustituciones no autoriza retirar por compras externas. */
  confirmedExternalRemovalLineIds?: readonly string[];
  lockedLineIds?: readonly string[];
}
/** Plan local puro: nunca accede al navegador ni ejecuta una modificación. */
export function planTransaction(snapshot: CartSnapshot, plan: PurchasePlan, authorization: TransactionAuthorization): TransactionPlan {
  if (!authorization.confirmed) throw new Error('Confirmación explícita requerida');
  if (authorization.authorizedFingerprint !== snapshot.fingerprint || authorization.currentFingerprint !== snapshot.fingerprint) throw new Error('Contexto cambiado; confirmar de nuevo');
  if (plan.status === 'incomplete') throw new Error('Plan incompleto');
  const selected = snapshot.lines.filter(l => l.selected);
  if (new Set(plan.selections.map(s => s.lineId)).size !== selected.length || plan.selections.length !== selected.length ||
    selected.some(l => !plan.selections.some(s => s.lineId === l.lineId && s.quantity === l.quantity))) throw new Error('Selecciones inválidas');
  const operations: Operation[] = [], externalShoppingList: PlanSelection[] = [];
  const add = (selection: PlanSelection, kind: Operation['kind']) => operations.push({ id: JSON.stringify([snapshot.fingerprint, selection.lineId, kind, offerKey(selection.offer)]), lineId: selection.lineId, selection, kind, status: 'pending' });
  for (const selection of plan.selections) {
    const line = selected.find(l => l.lineId === selection.lineId)!;
    const original = { lineId: line.lineId, quantity: line.quantity, offer: originalOffer(line, snapshot) };
    if (offerKey(selection.offer) === offerKey(original.offer)) continue;
    if (line.locked || authorization.lockedLineIds?.includes(line.lineId)) throw new Error('Línea bloqueada');
    if (line.marketplaceId !== 'aliexpress') throw new Error('Modificaciones externas no soportadas');
    if (selection.offer.marketplaceId !== 'aliexpress') {
      externalShoppingList.push(selection);
      if (authorization.confirmedExternalRemovalLineIds?.includes(line.lineId)) {
        add(original, 'remove-original'); add(original, 'verify-removal');
      }
    } else {
      add(selection, 'add-substitute'); add(selection, 'verify-substitute');
      add(original, 'remove-original'); add(original, 'verify-removal');
    }
  }
  return { fingerprint: snapshot.fingerprint, operations, externalShoppingList, recovery: 'assisted' };
}
/** Reductor inmutable e idempotente; un fallo detiene toda la secuencia. */
export function transitionOperation(plan: TransactionPlan, operationId: string, status: OperationStatus, error?: string): TransactionPlan {
  const index = plan.operations.findIndex(op => op.id === operationId);
  const operation = plan.operations[index];
  if (!operation) throw new Error('Operación desconocida');
  if (operation.status === status) return plan;
  if (plan.operations.some(op => op.status === 'failed')) throw new Error('Operación parcial: restauración asistida requerida');
  if (plan.operations.slice(0, index).some(op => op.status !== 'verified')) throw new Error('Operación previa sin verificar');
  const allowed = operation.status === 'pending' ? ['applied', 'failed'] : operation.status === 'applied' ? ['verified', 'failed'] : [];
  if (!allowed.includes(status)) throw new Error('Transición inválida');
  return { ...plan, operations: plan.operations.map((op, i) => i === index ? { ...op, status, ...(error === undefined ? {} : { error }) } : op) };
}
export function nextOperation(plan: TransactionPlan): Operation | undefined {
  if (plan.operations.some(op => op.status === 'failed')) return undefined;
  return plan.operations.find(op => op.status !== 'verified');
}
