import type { RoleCode } from './types';

export const roleNames: Record<RoleCode, string> = {
  OPERATOR: 'Vận hành',
  TECHNICIAN: 'Kỹ thuật viên',
  RELIABILITY_EXPERT: 'Chuyên gia độ tin cậy',
  MAINTENANCE_MANAGER: 'Trưởng bảo trì',
  PLANT_MANAGER: 'Quản lý nhà máy',
  SYSTEM_ADMIN: 'Quản trị hệ thống',
};

export const statusNames: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  STOPPED: 'Đang dừng',
  RETIRED: 'Ngừng quản lý',
};
export const canManageAssets = (roles: RoleCode[]) =>
  roles.includes('RELIABILITY_EXPERT') || roles.includes('MAINTENANCE_MANAGER');

export const displayDemoText = (value: string | null | undefined) =>
  (value ?? '')
    .replace(/\[DEMO\]\s*/gi, '')
    .replace(/\bDEMO-/gi, '')
    .replace(/\s+demo\b/gi, '');
export const canRecordReadings = (roles: RoleCode[]) =>
  roles.some((role) =>
    ['OPERATOR', 'TECHNICIAN', 'RELIABILITY_EXPERT'].includes(role),
  );
export const canUpdateIncidents = (roles: RoleCode[]) =>
  roles.some((role) =>
    ['TECHNICIAN', 'RELIABILITY_EXPERT', 'MAINTENANCE_MANAGER'].includes(role),
  );
export const riskLevelNames: Record<string, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Vừa',
  HIGH: 'Cao',
  VERY_HIGH: 'Rất cao',
  SAFETY_IMMEDIATE: 'Ưu tiên an toàn ngay',
};
export const assessmentStatusNames: Record<string, string> = {
  WAITING_DATA: 'Chờ bổ sung dữ liệu',
  DRAFT: 'Bản nháp',
  CONFIRMED: 'Đã xác nhận',
  SUPERSEDED: 'Đã thay thế',
  EMERGENCY_ESCALATED: 'Chuyển xử lý an toàn',
};
export const formatDate = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(value))
    : '—';
export const formatMoney = (value: string | number | null | undefined) =>
  value == null
    ? '—'
    : `${new Intl.NumberFormat('vi-VN').format(Number(value))} ₫`;
