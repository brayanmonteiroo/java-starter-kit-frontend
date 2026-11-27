/** Eventos gravados pelo AuditService (código interno → rótulo de UI). */
const EVENT_LABELS: Record<string, string> = {
  created: "Criado",
  updated: "Atualizado",
  deleted: "Excluído",
};

/** Tipos auditáveis (auditableType) → rótulo de UI. */
const TARGET_LABELS: Record<string, string> = {
  User: "Usuário",
  Role: "Perfil",
};

export function auditEventLabel(event: string | null | undefined): string {
  if (!event) return "—";
  return EVENT_LABELS[event] ?? event;
}

export function auditTargetLabel(
  type: string | null | undefined,
  id: number | null | undefined
): string {
  if (!type && (id == null || id === undefined)) return "—";
  const typeLabel = type ? (TARGET_LABELS[type] ?? type) : "Registro";
  if (id == null || id === undefined) return typeLabel;
  return `${typeLabel} #${id}`;
}
