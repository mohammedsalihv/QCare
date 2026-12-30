// The caller checks assignment, stage and inputs before applying a transition.
module.exports = function applyTransition(row, { command, note, action, owner, due }) {
  if (command === 'review') {
    row.review = note.trim();
    row.reviewedAt = new Date();
    row.status = 'Pending approval';
  } else if (command === 'return') {
    row.returns.push({ review: row.review, reason: note.trim(), at: new Date() });
    row.review = undefined;
    row.reviewedAt = undefined;
    row.status = 'HOD review';
  } else if (command === 'approve') {
    if (action) Object.assign(row, { action: action.trim(), owner, due });
    row.decision = note.trim();
    row.approvedAt = new Date();
    row.status = row.action ? 'Action open' : 'Approved';
  } else if (command === 'complete') {
    row.completion = note.trim();
    row.completedAt = new Date();
    row.status = 'Completed';
  }
}
