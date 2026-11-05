import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Auto-detect the machine IP from Expo's dev server hostUri
let host = 'localhost';
try {
  const hostUri = (Constants as any)?.expoConfig?.hostUri
    || (Constants as any)?.manifest?.hostUri
    || (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost
    || '';
  if (hostUri) {
    host = hostUri.split(':')[0];
  }
} catch {}

const BASE_URL = Platform.select({
  android: `http://${host}:4000/api`,
  default: `http://${host}:4000/api`,
});

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

let authToken: string | null = null;

export function setToken(token: string | null) {
  authToken = token;
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
}

export function getToken() {
  return authToken;
}

// Upload a local file URI to B2 via presigned URL — returns the fileKey
export async function uploadPhotoToB2(localUri: string, context: string = 'general'): Promise<string> {
  const presignRes = await uploadApi.getPresignedUploadUrl('image/jpeg', context);
  const { uploadUrl, fileKey } = presignRes.data;
  const response = await fetch(localUri);
  const blob = await response.blob();
  await fetch(uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': 'image/jpeg' } });
  return fileKey;
}

// Uploads — presigned URLs for B2
export const uploadApi = {
  getPresignedUploadUrl: (fileType: string, context?: string) => api.post('/uploads/presign', { fileType, context }),
};

// Auth — New Unified API
export const authApi = {
  checkAvailability: (phone: string, email: string) => api.post('/auth/check-availability', { phone, email }),
  resolvePhone: (phone: string) => api.post('/auth/resolve-phone', { phone }),
  registerOwner: (data: { name: string; familyName: string; email: string; phone: string; password: string; pin: string }) =>
    api.post('/auth/register-owner', data),
  verifyRegistrationOtp: (email: string, code: string) => api.post('/auth/verify-registration-otp', { email, code }),
  resolveInviteCode: (code: string) => api.get(`/auth/resolve-invite-code/${code}`),
  requestJoin: (data: { name: string; email: string; phone: string; pin: string; inviteCode: string }) =>
    api.post('/auth/request-join', data),
  verifyJoinOtp: (email: string, code: string) => api.post('/auth/verify-join-otp', { email, code }),
  login: (phone: string, pin: string) => api.post('/auth/login', { phone, pin }),
  forgotPin: (phone: string) => api.post('/auth/forgot-pin', { phone }),
  verifyPinResetOtp: (phone: string, code: string) => api.post('/auth/verify-pin-reset-otp', { phone, code }),
  resetPin: (resetToken: string, newPin: string) => api.post('/auth/reset-pin', { resetToken, newPin }),
  // Join Requests (owner/co-admin)
  getJoinRequests: (householdId: string) => api.get(`/households/${householdId}/join-requests`),
  approveJoinRequest: (requestId: string, role: string) => api.post(`/join-requests/${requestId}/approve`, { role }),
  rejectJoinRequest: (requestId: string) => api.post(`/join-requests/${requestId}/reject`),
  // Member management (kept for existing screens)
  updateMember: (memberId: string, data: any) => api.put(`/auth/members/${memberId}`, data),
  deleteMember: (memberId: string) => api.delete(`/auth/members/${memberId}`),
  // Legacy — kept for existing references
  requestOTP: (phone: string) => api.post('/auth/request-otp', { phone }),
  verifyOTP: (phone: string, code: string) => api.post('/auth/verify-otp', { phone, code }),
  directLogin: (phone: string) => api.post('/auth/direct-login', { phone }),
  getProfile: () => api.get('/auth/me'),
  updateProfile: (data: any) => api.put('/auth/me', data),
  addMember: (data: any) => api.post('/auth/add-member', data),
  changePin: (currentPin: string, newPin: string) => api.post('/auth/change-pin', { currentPin, newPin }),
  getMembers: () => api.get('/auth/household/members'),
  leaveHousehold: () => api.post('/auth/household/leave'),
  transferOwnership: (targetUserId: string, password: string) => api.post('/auth/transfer-ownership', { targetUserId, password }),
  initiateTransfer: (targetUserId: string, password: string, newPin: string, newOwnerPassword: string) => api.post('/transfer-ownership/initiate', { targetUserId, password, newPin, newOwnerPassword }),
  getActiveTransfer: () => api.get('/transfer-ownership/active'),
  voteTransfer: (requestId: string, vote: string) => api.post(`/transfer-ownership/${requestId}/vote`, { vote }),
  revoteTransfer: (requestId: string) => api.post(`/transfer-ownership/${requestId}/revote`),
  cancelTransfer: (requestId: string) => api.post(`/transfer-ownership/${requestId}/cancel`),
  regenerateInvite: () => api.post('/auth/household/regenerate-invite'),
  refreshToken: () => api.post('/auth/refresh-token'),
  logoutAllDevices: () => api.post('/auth/logout-all-devices'),
  unlockMember: (memberId: string) => api.post(`/auth/unlock-member/${memberId}`),
  getActivityLog: () => api.get('/auth/activity-log'),
};

// Expenses
export const expenseApi = {
  getAll: (month?: number, year?: number) => api.get('/expenses', { params: { month, year } }),
  getById: (id: string) => api.get(`/expenses/${id}`),
  create: (data: any) => api.post('/expenses', data),
  update: (id: string, data: any) => api.put(`/expenses/${id}`, data),
  delete: (id: string) => api.delete(`/expenses/${id}`),
  settle: (id: string) => api.post(`/expenses/${id}/settle`),
  getSettlements: () => api.get('/expenses/settlements'),
  getSummary: (month?: number, year?: number) => api.get('/expenses/summary', { params: { month, year } }),
  skipOccurrence: (id: string) => api.post(`/expenses/${id}/skip-occurrence`),
  stopRecurrence: (id: string) => api.post(`/expenses/${id}/stop-recurrence`),
};

// Bills
export const billApi = {
  getAll: () => api.get('/bills'),
  getById: (id: string) => api.get(`/bills/${id}`),
  create: (data: any) => api.post('/bills', data),
  update: (id: string, data: any) => api.put(`/bills/${id}`, data),
  pay: (id: string) => api.put(`/bills/${id}/pay`),
  unpay: (id: string) => api.put(`/bills/${id}/unpay`),
  delete: (id: string) => api.delete(`/bills/${id}`),
  skipOccurrence: (id: string) => api.post(`/bills/${id}/skip-occurrence`),
  stopRecurrence: (id: string) => api.post(`/bills/${id}/stop-recurrence`),
};

// Tasks
export const taskApi = {
  getAll: () => api.get('/tasks'),
  getById: (id: string) => api.get(`/tasks/${id}`),
  create: (data: any) => api.post('/tasks', data),
  update: (id: string, data: any) => api.put(`/tasks/${id}`, data),
  complete: (id: string) => api.post(`/tasks/${id}/complete`),
  uncomplete: (id: string) => api.post(`/tasks/${id}/uncomplete`),
  delete: (id: string) => api.delete(`/tasks/${id}`),
  skipOccurrence: (id: string) => api.post(`/tasks/${id}/skip-occurrence`),
  stopRecurrence: (id: string) => api.post(`/tasks/${id}/stop-recurrence`),
};

// Medicines
export const medicineApi = {
  getAll: () => api.get('/medicines'),
  getById: (id: string) => api.get(`/medicines/${id}`),
  create: (data: any) => api.post('/medicines', data),
  update: (id: string, data: any) => api.put(`/medicines/${id}`, data),
  log: (id: string, scheduledTime: string) => api.post(`/medicines/${id}/log`, { scheduledTime }),
  revertLog: (logId: string) => api.delete(`/medicines/log/${logId}`),
  delete: (id: string) => api.delete(`/medicines/${id}`),
};

// Announcements
export const announcementApi = {
  getAll: () => api.get('/announcements'),
  create: (data: any) => api.post('/announcements', data),
  pin: (id: string) => api.put(`/announcements/${id}/pin`),
  delete: (id: string) => api.delete(`/announcements/${id}`),
  markViewed: (id: string) => api.post(`/announcements/${id}/viewed`),
  getById: (id: string) => api.get(`/announcements/${id}`),
  update: (id: string, data: any) => api.put(`/announcements/${id}`, data),
  markRead: (id: string) => api.post(`/announcements/${id}/read`),
  getReadReceipts: (id: string) => api.get(`/announcements/${id}/read-receipts`),
};

// Calendar
export const calendarApi = {
  getAll: (month?: number, year?: number) => api.get('/calendar', { params: { month, year } }),
  create: (data: any) => api.post('/calendar', data),
  delete: (id: string) => api.delete(`/calendar/${id}`),
};

// Notifications
export const notificationApi = {
  getAll: () => api.get('/notifications'),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  dismiss: (id: string) => api.put(`/notifications/${id}/dismiss`),
  getPreferences: () => api.get('/notification-preferences'),
  updatePreferences: (data: any) => api.put('/notification-preferences', data),
};

export default api;
