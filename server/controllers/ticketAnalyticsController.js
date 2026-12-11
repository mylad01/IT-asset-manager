import * as ticketAnalyticsService from '../services/ticketAnalyticsService.js';

export async function getAnalytics(req, res) {
  // Read-Only is a read-everything role: it gets the global ticket queue,
  // not the assignee-scoped view (which is always empty for it).
  const seesAll = req.user.isRoot || req.user.role === 'Read-Only';
  const analytics = await ticketAnalyticsService.getAnalytics(req.user.id, seesAll);
  res.json(analytics);
}
