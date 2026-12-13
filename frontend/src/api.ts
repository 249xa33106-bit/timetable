const BASE = "/api";

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail));
  }
  return res.json();
}

export const api = {
  getInstitution: () => req<any>("/institution"),
  getAcademicYears: () => req<any[]>("/academic-years"),
  createAcademicYear: (data: any) => req<any>("/academic-years", { method: "POST", body: JSON.stringify(data) }),
  duplicateSession: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/duplicate`, { method: "POST", body: JSON.stringify(data) }),

  getDepartments: () => req<any[]>("/departments"),
  createDepartment: (data: any) => req<any>("/departments", { method: "POST", body: JSON.stringify(data) }),
  getBranches: () => req<any[]>("/branches"),
  getSections: (sessionId: number) => req<any[]>(`/sessions/${sessionId}/sections`),
  createSection: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/sections`, { method: "POST", body: JSON.stringify(data) }),

  getRooms: () => req<any[]>("/rooms"),
  createRoom: (data: any) => req<any>("/rooms", { method: "POST", body: JSON.stringify(data) }),

  getSubjects: () => req<any[]>("/subjects"),
  createSubject: (data: any) => req<any>("/subjects", { method: "POST", body: JSON.stringify(data) }),

  getFaculty: () => req<any[]>("/faculty"),
  createFaculty: (data: any) => req<any>("/faculty", { method: "POST", body: JSON.stringify(data) }),
  updateFaculty: (id: number, data: any) => req<any>(`/faculty/${id}`, { method: "PUT", body: JSON.stringify(data) }),

  getRequirements: (sessionId: number) => req<any[]>(`/sessions/${sessionId}/requirements`),
  createRequirement: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/requirements`, { method: "POST", body: JSON.stringify(data) }),

  getGlobalBlocks: (sessionId: number) => req<any[]>(`/sessions/${sessionId}/global-blocks`),
  createGlobalBlock: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/global-blocks`, { method: "POST", body: JSON.stringify(data) }),
  deleteGlobalBlock: (id: number) => req<any>(`/global-blocks/${id}`, { method: "DELETE" }),

  checkFeasibility: (sessionId: number) => req<any>(`/sessions/${sessionId}/feasibility`, { method: "POST" }),
  startGeneration: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/generate`, { method: "POST", body: JSON.stringify(data) }),
  getJob: (jobId: number) => req<any>(`/jobs/${jobId}`),
  cancelJob: (jobId: number) => req<any>(`/jobs/${jobId}/cancel`, { method: "POST" }),

  getVersions: (sessionId: number) => req<any[]>(`/sessions/${sessionId}/versions`),
  getEvents: (versionId: number) => req<any[]>(`/versions/${versionId}/events`),
  toggleLock: (versionId: number, eventId: number) =>
    req<any>(`/versions/${versionId}/events/${eventId}/toggle-lock`, { method: "POST" }),
  moveEvent: (versionId: number, data: { event_id: number; target_day: string; target_period_code: string }) =>
    req<any>(`/versions/${versionId}/events/move`, { method: "POST", body: JSON.stringify(data) }),
  validateVersion: (versionId: number) => req<any>(`/versions/${versionId}/validate`, { method: "POST" }),
  publishVersion: (versionId: number, data: any) =>
    req<any>(`/versions/${versionId}/publish`, { method: "POST", body: JSON.stringify(data) }),

  getLeaves: (sessionId: number) => req<any[]>(`/sessions/${sessionId}/leaves`),
  createLeave: (sessionId: number, data: any) =>
    req<any>(`/sessions/${sessionId}/leaves`, { method: "POST", body: JSON.stringify(data) }),
};
