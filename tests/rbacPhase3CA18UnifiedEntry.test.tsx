// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LoginView } from '../src/components/auth/LoginView';
import { TeacherPortalView } from '../src/components/timetable/TeacherPortalView';
import { PublicStudentScheduleView } from '../src/components/timetable/PublicStudentScheduleView';
import { storageService } from '../src/services/storageService';
import { User } from '../src/types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('PHASE 3C-A18 — Unified Multi-Portal Entry & School-Aware Public Schedule', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  const setInputValue = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  it('entry page exposes only the teacher and student portals before showing credentials', async () => {
    await act(async () => {
      root.render(<LoginView onLoginSuccess={() => {}} onOpenTeacherPortal={() => {}} onOpenPublicSchedule={() => {}} />);
    });

    expect(container.querySelector('[data-testid="entry-teacher"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="entry-student"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="entry-system"]')).toBeNull();
    expect(container.querySelector('[data-testid="entry-staff"]')).toBeNull();
    expect(container.querySelector('#input-email')).toBeNull();
    expect(container.querySelector('#input-password')).toBeNull();
    expect(container.querySelector('select')).toBeNull();
  });

  it('entry page offers no administrative credential form; administration enters through the teacher portal', async () => {
    await act(async () => {
      root.render(<LoginView onLoginSuccess={() => {}} onOpenTeacherPortal={() => {}} onOpenPublicSchedule={() => {}} />);
    });

    expect(container.querySelector('#input-email')).toBeNull();
    expect(container.textContent || '').not.toContain('دخول مدير النظام');
    expect(container.textContent || '').not.toContain('دخول العاملين');
    expect(container.textContent || '').not.toContain('اختر دورك');
  });

  it('teacher card opens its portal and student card opens secure student credentials', async () => {
    const teacher = vi.fn();

    await act(async () => {
      root.render(<LoginView onLoginSuccess={() => {}} onOpenTeacherPortal={teacher} onOpenPublicSchedule={() => {}} />);
    });

    await act(async () => {
      (container.querySelector('[data-testid="entry-teacher"]') as HTMLButtonElement).click();
    });

    expect(teacher).toHaveBeenCalledTimes(1);

    await act(async () => {
      (container.querySelector('[data-testid="entry-student"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('#input-student-code')).not.toBeNull();
    expect(container.querySelector('#input-password')).not.toBeNull();
    expect(container.querySelector('#input-email')).toBeNull();
    expect(container.textContent || '').toContain('كود الطالب');
  });

  it('student portal offers schedule browsing without registration alongside secure credentials', async () => {
    const publicSchedule = vi.fn();

    await act(async () => {
      root.render(<LoginView onLoginSuccess={() => {}} onOpenTeacherPortal={() => {}} onOpenPublicSchedule={publicSchedule} />);
    });

    await act(async () => {
      (container.querySelector('[data-testid="entry-student"]') as HTMLButtonElement).click();
    });

    const browseButtons = Array.from(container.querySelectorAll('button')).filter(b => (b.textContent || '').includes('تصفح الجدول بدون تسجيل'));
    expect(browseButtons.length).toBe(1);

    await act(async () => {
      (browseButtons[0] as HTMLButtonElement).click();
    });

    expect(publicSchedule).toHaveBeenCalledTimes(1);
    // The credential form remains available for private student data.
    expect(container.querySelector('#input-student-code')).not.toBeNull();
  });

  it('teacher portal hands a SystemAdmin account to the main app (unified entry)', async () => {
    const systemAdmin: User = {
      id: 'SYS-1',
      fullName: 'System Admin',
      role: 'SystemAdmin',
      accessScope: 'GLOBAL',
      allowedSchoolIds: ['SCH-BADR', 'SCH-DAMIETTA'],
      activeSchoolId: '',
      sessionToken: 'system-session',
    };
    const teacherLogin = vi.spyOn(storageService, 'teacherLogin').mockResolvedValue({ success: false, code: 'INVALID_CREDENTIALS', message: 'invalid' });
    const login = vi.spyOn(storageService, 'login').mockResolvedValue({ success: true, user: systemAdmin });
    const onStaffLogin = vi.fn();

    await act(async () => {
      root.render(<TeacherPortalView onStaffLogin={onStaffLogin} />);
      await Promise.resolve();
    });

    const usernameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    expect(usernameInput).not.toBeNull();
    expect(passwordInput).not.toBeNull();

    await act(async () => {
      setInputValue(usernameInput, 'system.admin');
      setInputValue(passwordInput, 'password-value');
      (container.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(teacherLogin).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenCalledWith('system.admin', 'password-value');
    expect(onStaffLogin).toHaveBeenCalledTimes(1);
    expect(onStaffLogin).toHaveBeenCalledWith(systemAdmin);
  });

  it('teacher portal unified entry rejects a Student-role account and revokes its session', async () => {
    const studentUser: User = {
      id: 'STU-1',
      fullName: 'Student',
      role: 'Student',
      accessScope: 'SELF',
      schoolId: 'SCH-BADR',
      sessionToken: 'student-session',
    };
    vi.spyOn(storageService, 'teacherLogin').mockResolvedValue({ success: false, code: 'INVALID_CREDENTIALS', message: 'invalid' });
    vi.spyOn(storageService, 'login').mockResolvedValue({ success: true, user: studentUser });
    const logout = vi.spyOn(storageService, 'logoutStaffSession').mockResolvedValue();
    const onStaffLogin = vi.fn();

    await act(async () => {
      root.render(<TeacherPortalView onStaffLogin={onStaffLogin} />);
      await Promise.resolve();
    });

    const usernameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(usernameInput, 'student.code');
      setInputValue(passwordInput, 'password-value');
      (container.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onStaffLogin).not.toHaveBeenCalled();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(container.textContent || '').toContain('حساب الطالب يدخل من بوابة الطالب');
  });

  it('public student schedule starts with school selection and loads grade/class options from that school', async () => {
    vi.spyOn(storageService, 'getPublicSchools').mockResolvedValue({
      success: true,
      schools: [
        { schoolId: 'SCH-BADR', schoolCode: 'BADR', schoolName: 'مدرسة إبدأ - بدر' },
        { schoolId: 'SCH-DAMIETTA', schoolCode: 'DAMIETTA', schoolName: 'مدرسة إبدأ - دمياط' },
      ],
    });
    const options = vi.spyOn(storageService, 'getPublicScheduleOptions').mockResolvedValue({
      success: true,
      school: { schoolId: 'SCH-BADR', schoolCode: 'BADR', schoolName: 'مدرسة إبدأ - بدر' },
      grades: [{ id: 'G1', name: 'الصف الأول الثانوي' }],
      classrooms: [{ id: 'C1', name: '1/1', gradeId: 'G1', gradeName: 'الصف الأول الثانوي' }],
    });

    await act(async () => {
      root.render(<PublicStudentScheduleView />);
      await Promise.resolve();
    });

    const schoolSelect = container.querySelector('#select-public-school') as HTMLSelectElement;
    expect(schoolSelect).not.toBeNull();

    await act(async () => {
      schoolSelect.value = 'SCH-BADR';
      schoolSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });

    expect(options).toHaveBeenCalledWith('SCH-BADR');
    expect(container.querySelector('#select-public-grade')).not.toBeNull();
    expect(container.querySelector('#select-public-classroom')).not.toBeNull();
  });

  it('public schedule backend exposes safe school metadata and blocks inactive school schedules', () => {
    const gas = fs.readFileSync(path.resolve(process.cwd(), 'google-apps-script/Code.gs'), 'utf8');

    const schoolsStart = gas.indexOf('function getPublicSchoolsSafe');
    const optionsStart = gas.indexOf('function getPublicScheduleOptionsSafe', schoolsStart);
    const schoolsSection = gas.slice(schoolsStart, optionsStart);
    expect(schoolsSection).toContain("String(s.status || '').trim() === 'Active'");
    expect(schoolsSection).toContain('schoolId:');
    expect(schoolsSection).toContain('schoolCode:');
    expect(schoolsSection).toContain('schoolName:');
    expect(schoolsSection).not.toContain('spreadsheetId:');

    const publicActionStart = gas.indexOf("if (action === 'getPublicClassSchedule')");
    const publicActionEnd = gas.indexOf('// First Login Password Setup', publicActionStart);
    const publicAction = gas.slice(publicActionStart, publicActionEnd);
    expect(publicAction).toContain("String(publicScheduleCtx.status || '').trim() !== 'Active'");
  });

  it('SystemAdmin credential rotation is server-only and deletes plaintext password property after success', () => {
    const gas = fs.readFileSync(path.resolve(process.cwd(), 'google-apps-script/Code.gs'), 'utf8');
    const fnStart = gas.indexOf('function configureSystemAdminFromScriptProperties');
    const verifyStart = gas.indexOf('function verifyInitialSystemProvisioning', fnStart);
    const fn = gas.slice(fnStart, verifyStart);

    expect(fn).toContain("props.getProperty('SYSTEM_ADMIN_EMAIL')");
    expect(fn).toContain("props.getProperty('SYSTEM_ADMIN_PASSWORD')");
    expect(fn).toContain("configuredUser.role = 'SystemAdmin'");
    expect(fn).toContain("configuredUser.schoolId = ''");
    expect(fn).toContain("configuredUser.employeeId = ''");
    expect(fn).toContain("props.deleteProperty('SYSTEM_ADMIN_PASSWORD')");
    expect(fn).toContain("accessScope: 'GLOBAL'");

    const doPostStart = gas.indexOf('function doPost');
    const helperStart = gas.indexOf('function configureSystemAdminFromScriptProperties');
    const publicDispatch = gas.slice(doPostStart, helperStart);
    expect(publicDispatch).not.toContain("action === 'configureSystemAdminFromScriptProperties'");
  });
});
