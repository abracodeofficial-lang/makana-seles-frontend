import client from './client';

// ── AUTH
export const authApi = {
  login:          (data) => client.post('/auth/login', data),
  logout:         ()     => client.post('/auth/logout'),
  me:             ()     => client.get('/auth/me'),
  changePassword: (data) => client.post('/auth/change-password', data),
  forgotPassword: (email) => client.post('/auth/forgot-password', { email }),
  resetPassword:  (data) => client.post('/auth/reset-password', data),
};

// ── سجل العمليات (للأدمن فقط)
export const auditApi = {
  list: (params) => client.get('/audit-logs', { params }),
};

// ── المحذوفات (للأدمن فقط)
export const trashApi = {
  summary: ()         => client.get('/trash/summary'),
  list:    (params)   => client.get('/trash', { params }),
  restore: (type, id) => client.post(`/trash/${type}/${id}/restore`),
};

// ── OWNERS
export const ownersApi = {
  list:       (params)     => client.get('/owners', { params }),
  show:       (id)         => client.get(`/owners/${id}`),
  create:     (data)       => client.post('/owners', data),
  phoneCheck: (phone, except) => client.get('/owners/phone-check', { params: { phone, except } }),
  update:     (id, data)   => client.put(`/owners/${id}`, data),
  delete:     (id)         => client.delete(`/owners/${id}`),
  properties: (id)         => client.get(`/owners/${id}/properties`),
  export:     (params)     => client.get('/owners/export', { params }),
};

// ── لوحتي (الملاك)
export const ownerBoardApi = {
  list:      (params)   => client.get('/owner-board', { params }),
  show:      (id)       => client.get(`/owner-board/${id}`),
  addUpdate: (id, data) => client.post(`/owner-board/${id}/updates`, data),
  journey:   (id, data) => client.patch(`/owner-board/${id}/journey`, data),
  assign:    (data)     => client.post('/owner-board/assign', data),
  team:         ()     => client.get('/owner-board/team'),
  addMember:    (id)   => client.post('/owner-board/team', { employee_id: id }),
  removeMember: (id)   => client.delete(`/owner-board/team/${id}`),
};

// ── PROPERTIES
export const propertiesApi = {
  list:           (params)     => client.get('/properties', { params }),
  show:           (id)         => client.get(`/properties/${id}`),
  create:         (data)       => client.post('/properties', data),
  update:         (id, data)   => client.put(`/properties/${id}`, data),
  nextCode:       (params)     => client.get('/properties/next-code', { params }),
  changeStatus:   (id, status) => client.patch(`/properties/${id}/status`, { status }),
  delete:         (id)         => client.delete(`/properties/${id}`),
  uploadDocument: (id, formData) => client.post(`/properties/${id}/documents`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  deleteDocument: (id, docId) => client.delete(`/properties/${id}/documents/${docId}`),
  documentFile:   (id, docId) => client.get(`/properties/${id}/documents/${docId}/file`, { responseType: 'blob' }),
  export:         (params)     => client.get('/properties/export', { params }),
  markReady:      (id)         => client.post(`/properties/${id}/ready`),
  uploadImages:   (id, formData) => client.post(`/properties/${id}/images`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  deleteImage:    (id, imageId) => client.delete(`/properties/${id}/images/${imageId}`),
};

// ── المالية: حجز العقار واستمارته
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };
export const bookingsApi = {
  show:      (propertyId)     => client.get(`/properties/${propertyId}/booking`),
  save:      (propertyId, fd) => client.post(`/properties/${propertyId}/booking`, fd, multipart),
  cancel:    (propertyId)     => client.delete(`/properties/${propertyId}/booking`),
  idImage:   (propertyId)     => client.get(`/properties/${propertyId}/booking/id-image`, { responseType: 'blob' }),
  customers: (q, propertyId)  => client.get('/properties/booking-customers', { params: { q, property_id: propertyId } }),
  stamp:     ()               => client.get('/properties/booking-stamp', { responseType: 'blob' }),
  saveStamp: (file)           => { const fd = new FormData(); fd.append('stamp', file); return client.post('/properties/booking-stamp', fd, multipart); },
};

// ── مسودات العقارات
export const propertyDraftsApi = {
  list:   ()         => client.get('/property-drafts'),
  save:   (id, data) => (id ? client.put(`/property-drafts/${id}`, { data }) : client.post('/property-drafts', { data })),
  delete: (id)       => client.delete(`/property-drafts/${id}`),
};

// ── النشر
export const publishingApi = {
  list:          (params)  => client.get('/publishing', { params }),
  show:          (id)      => client.get(`/publishing/properties/${id}`),
  publish:       (id, platforms) => client.post(`/publishing/properties/${id}/publish`, { platforms }),
  approve:       (id)      => client.post(`/publishing/properties/${id}/approve`),
  unpublish:     (id, platforms) => client.post(`/publishing/properties/${id}/unpublish`, { platforms }),
  returnToEntry: (id, note) => client.post(`/publishing/properties/${id}/return`, { note }),
  confirmManual: (id, platform, url) => client.post(`/publishing/properties/${id}/confirm/${platform}`, { url }),
  pack:          (id)      => client.get(`/publishing/properties/${id}/pack`),
  imagesZip:     (id)      => client.get(`/publishing/properties/${id}/images-zip`, { responseType: 'blob' }),
  settings:      ()        => client.get('/publishing/settings'),
  updateSettings: (data)   => client.put('/publishing/settings', data),
  regenerateFeedToken: ()  => client.post('/publishing/settings/regenerate-feed-token'),
  testWordpress:       ()  => client.post('/publishing/settings/test-wordpress'),
};

// ── LEADS
export const leadsApi = {
  list:               (params)   => client.get('/leads', { params }),
  show:               (id)       => client.get(`/leads/${id}`),
  create:             (data)     => client.post('/leads', data),
  update:             (id, data) => client.put(`/leads/${id}`, data),
  delete:             (id)       => client.delete(`/leads/${id}`),
  updateStatus:       (id, data) => client.patch(`/leads/${id}/status`, data),
  updateOperationStatus: (id, data) => client.patch(`/leads/${id}/operation-status`, data),
  assignSpecialist:      (id, data) => client.patch(`/leads/${id}/assign-specialist`, data),
  updateSpecialistStage: (id, data) => client.patch(`/leads/${id}/specialist-stage`, data),
  export:                (params)   => client.get('/leads/export', { params }),
  phoneCheck:            (phone, except) => client.get('/leads/phone-check', { params: { phone, except } }),
  propertyLookup:        (code)     => client.get('/leads/property-lookup', { params: { code } }),
  propertyStore:         (data)     => client.post('/leads/property', data),
  propertySuggest:       (q)        => client.get('/leads/property-suggest', { params: { q } }),
};

// ── LEAD REQUESTS (مهتم × عقار) وسجل تحديثاتها
export const teamDashboardApi = {
  roles: () => client.get('/team-roles'),
  get: (params) => client.get('/team-dashboard', { params }),
  employee: (id, params) => client.get(`/team-dashboard/employee/${id}`, { params }),
};

export const leadRequestsApi = {
  board:             (params)       => client.get('/lead-requests/board', { params }),
  clients:           (params)       => client.get('/lead-requests/clients', { params }),
  visits:            (params)       => client.get('/lead-requests/visits', { params }),
  visitStatus:       (id, data)     => client.patch(`/lead-requests/visits/${id}`, data),
  create:            (leadId, data) => client.post(`/leads/${leadId}/requests`, data),
  addUpdate:         (id, data)     => client.post(`/lead-requests/${id}/updates`, data),
  location:          (id, data)     => client.post(`/lead-requests/${id}/location`, data),
  editUpdate:        (updateId, data) => client.put(`/lead-request-updates/${updateId}`, data),
  handover:          (id, data)     => client.patch(`/lead-requests/${id}/handover`, data),
  stage:             (id, data)     => client.patch(`/lead-requests/${id}/stage`, data),
  operationEmployee: (id, data)     => client.patch(`/lead-requests/${id}/operation-employee`, data),
  status:            (id, data)     => client.patch(`/lead-requests/${id}/status`, data),
  propertyDetails:   (id)           => client.get(`/lead-requests/${id}/property`),
  cancel:            (id, data)     => client.delete(`/lead-requests/${id}`, { data }),
  transferOptions:   ()             => client.get('/lead-requests/transfer-options'),
  bulkTransfer:      (data)         => client.post('/lead-requests/bulk-transfer', data),
};

// ── VISITS
export const visitsApi = {
  list:    (params)   => client.get('/visits', { params }),
  create:  (data)     => client.post('/visits', data),
  confirm: (id)       => client.patch(`/visits/${id}/confirm`),
  cancel:  (id, data) => client.patch(`/visits/${id}/cancel`, data),
};

// ── EMPLOYEES
export const employeesApi = {
  list:          (params)       => client.get('/employees', { params }),
  show:          (id)           => client.get(`/employees/${id}`),
  create:        (data)         => client.post('/employees', data),
  quickSpecialist: (data)       => client.post('/employees/quick-specialist', data),
  update:        (id, data)     => client.put(`/employees/${id}`, data),
  suspend:       (id)           => client.patch(`/employees/${id}/suspend`),
  activate:      (id)           => client.patch(`/employees/${id}/activate`),
  updateSalary:  (id, data)     => client.post(`/employees/${id}/salary`, data),
  uploadDoc:     (id, formData) => client.post(`/employees/${id}/documents`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  deleteDoc:     (id, docId)    => client.delete(`/employees/${id}/documents/${docId}`),
  leaveBalances: (id)           => client.get(`/employees/${id}/leave-balances`),
  updateHireDate:(id, hire_date)=> client.patch(`/employees/${id}/hire-date`, { hire_date }),
  updateGroup:   (id, data)     => client.patch(`/employees/${id}/permission-group`, data),
  getPermissions:(id)           => client.get(`/employees/${id}/permissions`),
  updatePermissions: (id, data) => client.put(`/employees/${id}/permissions`, data),
  sendWelcomeEmails: ()          => client.post('/employees/send-welcome-emails'),
  resetPassword:     (id, data)  => client.patch(`/employees/${id}/reset-password`, data),
};

// ── PERMISSION GROUPS (الأدوار)
export const permissionGroupsApi = {
  list:   ()       => client.get('/permission-groups'),
  show:   (id)     => client.get(`/permission-groups/${id}`),
  create: (data)   => client.post('/permission-groups', data),
  update: (id, data) => client.put(`/permission-groups/${id}`, data),
  remove: (id)     => client.delete(`/permission-groups/${id}`),
};

// ── ATTENDANCE
export const attendanceApi = {
  list:    (params) => client.get('/attendance', { params }),
  store:   (data)   => client.post('/attendance', data),
  approve: (id)     => client.patch(`/attendance/${id}/approve`),
  export:  (params) => client.get('/attendance/export', { params }),
  online:  ()       => client.get('/attendance/online'),
};

// وقت/تاريخ جهاز الموظف نفسه (مو وقت السيرفر) — يُرسل مع كل بصمة
const deviceNow = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
};

// ── PUNCH (بصمة الموظف)
export const punchApi = {
  today:      ()       => client.get('/punch/today', { params: deviceNow() }),
  checkIn:    ()       => client.post('/punch/check-in', deviceNow()),
  checkOut:   (data = {}) => client.post('/punch/check-out', { ...deviceNow(), ...data }),
  breakStart: ()       => client.post('/punch/break-start', deviceNow()),
  breakEnd:   ()       => client.post('/punch/break-end', deviceNow()),
  history:    (params) => client.get('/punch/history', { params }),
};

// ── LEAVE REQUESTS
export const leaveRequestsApi = {
  list:           (params)   => client.get('/leave-requests', { params }),
  balances:       (year)     => client.get('/leave-requests/balances', { params: { year } }),
  create:         (formData) => client.post('/leave-requests', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  managerApprove: (id, data) => client.patch(`/leave-requests/${id}/manager-approve`, data),
  managerReject:  (id, data) => client.patch(`/leave-requests/${id}/manager-reject`, data),
  managerInquire: (id, data) => client.patch(`/leave-requests/${id}/manager-inquire`, data),
  hrApprove:      (id, data) => client.patch(`/leave-requests/${id}/hr-approve`, data),
  hrReject:       (id, data) => client.patch(`/leave-requests/${id}/hr-reject`, data),
  hrInquire:      (id, data) => client.patch(`/leave-requests/${id}/hr-inquire`, data),
  clarify:        (id, data) => client.patch(`/leave-requests/${id}/clarify`, data),
};

// ── PERMISSIONS
export const permissionsApi = {
  list:    (params)   => client.get('/permission-requests', { params }),
  create:  (data)     => client.post('/permission-requests', data),
  approve: (id, data) => client.patch(`/permission-requests/${id}/approve`, data),
  reject:  (id, data) => client.patch(`/permission-requests/${id}/reject`, data),
  inquire: (id, data) => client.patch(`/permission-requests/${id}/inquire`, data),
  clarify: (id, data) => client.patch(`/permission-requests/${id}/clarify`, data),
};

// ── LOOKUP
export const lookupApi = {
  cities:              ()        => client.get('/lookup/cities'),
  directions:          ()        => client.get('/lookup/directions'),
  priceCategories:     ()        => client.get('/lookup/price-categories'),
  neighborhoods:       (city_id) => client.get('/lookup/neighborhoods', { params: { city_id } }),
  allNeighborhoods:    ()        => client.get('/lookup/neighborhoods', { params: { all: 1 } }),
  hr:                  ()        => client.get('/lookup/hr'),
  leaveTypes:          ()        => client.get('/lookups/leave-types'),
  permissionDurations: ()        => client.get('/lookups/permission-durations'),
  propertyTypes:       ()        => client.get('/lookups/property-types'),
  interestLevels:      ()        => client.get('/lookups/interest-levels'),
  boardTargets:        ()        => client.get('/lookups/board-targets'),
};

// ── تخصيص موظفي الأوبريشن لأنواع العقارات
export const specialistAssignmentsApi = {
  list:   ()       => client.get('/lookups/specialist-assignments'),
  create: (data)   => client.post('/lookups/specialist-assignments', data),
  delete: (id)     => client.delete(`/lookups/specialist-assignments/${id}`),
};

export const operationAssignmentsApi = {
  list:   ()       => client.get('/lookups/operation-assignments'),
  create: (data)   => client.post('/lookups/operation-assignments', data),
  delete: (id)     => client.delete(`/lookups/operation-assignments/${id}`),
};

// ── رسائل واتساب جماعية
export const broadcastApi = {
  recipients:      (params)        => client.get('/broadcast/recipients', { params }),
  lists:           (audience)      => client.get('/broadcast/lists', { params: { audience } }),
  createList:      (data)          => client.post('/broadcast/lists', data),
  updateList:      (id, data)      => client.put(`/broadcast/lists/${id}`, data),
  deleteList:      (id)            => client.delete(`/broadcast/lists/${id}`),
  campaigns:       (params)        => client.get('/broadcast/campaigns', { params }),
  createCampaign:  (data)          => client.post('/broadcast/campaigns', data),
  campaign:        (id)            => client.get(`/broadcast/campaigns/${id}`),
  setRecipient:    (id, rid, status) => client.patch(`/broadcast/campaigns/${id}/recipients/${rid}`, { status }),
  deleteCampaign:  (id)            => client.delete(`/broadcast/campaigns/${id}`),
  autoSend:        (id, action)    => client.patch(`/broadcast/campaigns/${id}/auto`, { action }),
  // ربط الواتساب (برنامج كمبيوتر المكتب)
  gateway:         ()              => client.get('/broadcast/gateway'),
  gatewaySettings: (data)          => client.put('/broadcast/gateway/settings', data),
  gatewayLogout:   ()              => client.post('/broadcast/gateway/logout'),
  gatewayToken:    ()              => client.post('/broadcast/gateway/token'),
  gatewayDownload: ()              => client.get('/broadcast/gateway/download', { responseType: 'blob' }),
};

// ── PUSH (إشعارات الجهاز)
export const pushApi = {
  publicKey:   ()     => client.get('/push/public-key'),
  subscribe:   (sub)  => client.post('/push/subscribe', sub),
  unsubscribe: (endpoint) => client.post('/push/unsubscribe', { endpoint }),
  test:        ()     => client.post('/push/test'),
};

// ── NOTIFICATIONS
export const notificationsApi = {
  list:        (params) => client.get('/notifications', { params }),
  markRead:    (id)     => client.patch(`/notifications/${id}/read`),
  markAllRead: ()       => client.patch('/notifications/read-all'),
  delete:      (id)     => client.delete(`/notifications/${id}`),
  clearAll:    ()       => client.delete('/notifications/clear-all'),
};