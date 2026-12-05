export const appMetrics = {
  startedAt: Date.now(),
  httpRequestsTotal: 0,
  httpRequestsByStatus: new Map<number, number>(),
  ingestedSamplesTotal: 0,
  lastDbQueryMs: 0,

  recordRequest(statusCode: number) {
    this.httpRequestsTotal += 1;
    this.httpRequestsByStatus.set(statusCode, (this.httpRequestsByStatus.get(statusCode) ?? 0) + 1);
  },
};
