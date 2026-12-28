type NamedId = { id: string; name: string };
type AssignmentRow = { departmentId: string };

export function departmentOptionsForRow(
  items: NamedId[] | undefined,
  rows: AssignmentRow[],
  index: number,
) {
  const taken = new Set(
    rows
      .filter((row, i) => i !== index && row.departmentId)
      .map((row) => row.departmentId),
  );
  return (items ?? [])
    .filter((d) => !taken.has(d.id))
    .map((d) => ({ id: d.id, label: d.name }));
}

export function canAddAssignmentRow(
  departmentCount: number,
  rowCount: number,
) {
  return departmentCount === 0 || rowCount < departmentCount;
}
