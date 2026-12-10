import React, { useCallback, useEffect, useState } from "react";
import { Database, Download, KeyRound, Plus, ShieldCheck, UserCheck, UserPlus, UserX } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { formatBytes, formatDateTime } from "../lib/format";
import type { AppSettings, BackupRecord, User } from "../types";

interface SettingsPageProps {
  user: User;
  appSettings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  appSettings,
  onSettingsUpdated,
}) => {
  const isAdmin = user.role === "admin";

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdMessage, setPwdMessage] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  // Branding settings
  const [branding, setBranding] = useState<AppSettings>(appSettings);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);
  const [savingBrand, setSavingBrand] = useState(false);

  // Users
  const [users, setUsers] = useState<User[]>([]);
  const [newUser, setNewUser] = useState({
    username: "",
    full_name: "",
    password: "",
    role: "operator" as "admin" | "operator",
  });
  const [userError, setUserError] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  // Backups
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [creatingBackup, setCreatingBackup] = useState<"json" | "xlsx" | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    try {
      const bks = await api.listBackups();
      setBackups(bks);
      if (isAdmin) {
        const us = await api.listUsers();
        setUsers(us);
      }
    } catch {
      // handled per section
    }
  }, [isAdmin]);

  useEffect(() => {
    setBranding(appSettings);
  }, [appSettings]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMessage(null);
    setPwdError(null);
    setSavingPwd(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      setPwdMessage(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setPwdError(err instanceof ApiError ? err.message : "Failed to update password.");
    } finally {
      setSavingPwd(false);
    }
  };

  const handleBrandingSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandMessage(null);
    setSavingBrand(true);
    try {
      const updated = await api.updateSettings(branding);
      onSettingsUpdated(updated);
      setBrandMessage("Company settings saved.");
    } catch (err) {
      setBrandMessage(err instanceof ApiError ? err.message : "Failed to save settings.");
    } finally {
      setSavingBrand(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setCreatingUser(true);
    try {
      await api.createUser(newUser);
      setNewUser({ username: "", full_name: "", password: "", role: "operator" });
      const us = await api.listUsers();
      setUsers(us);
    } catch (err) {
      setUserError(err instanceof ApiError ? err.message : "Failed to create employee.");
    } finally {
      setCreatingUser(false);
    }
  };

  const toggleUserActive = async (target: User) => {
    setUserError(null);
    try {
      await api.updateUser(target.id, { is_active: !target.is_active });
      const us = await api.listUsers();
      setUsers(us);
    } catch (err) {
      setUserError(err instanceof ApiError ? err.message : "Failed to update employee status.");
    }
  };

  const handleCreateBackup = async (fmt: "json" | "xlsx") => {
    setCreatingBackup(fmt);
    setBackupError(null);
    try {
      await api.createBackup(fmt);
      const bks = await api.listBackups();
      setBackups(bks);
    } catch (err) {
      setBackupError(err instanceof ApiError ? err.message : "Failed to create backup.");
    } finally {
      setCreatingBackup(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-charcoal-900">Settings &amp; Administration</h1>
        <p className="text-sm text-charcoal-600">
          Security credentials, employee access control, and database backups.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account & Password */}
        <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-ivory-200 pb-3">
            <KeyRound className="h-4 w-4 text-gold-600" />
            <h2 className="text-sm font-semibold text-charcoal-900">Account &amp; Password</h2>
          </div>

          <div className="mt-4 rounded-md border border-ivory-200 bg-ivory-50 px-3.5 py-2.5 text-xs text-charcoal-700">
            Signed in as <span className="font-semibold text-charcoal-900">{user.full_name}</span> (@
            {user.username}) &bull; Role:{" "}
            <span className="font-semibold uppercase text-gold-700">{user.role}</span>
          </div>

          <form onSubmit={handlePasswordChange} className="mt-4 space-y-3">
            {pwdMessage && (
              <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {pwdMessage}
              </div>
            )}
            {pwdError && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {pwdError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-charcoal-700">
                Current Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-charcoal-700">
                New Password (min 6 characters)
              </label>
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingPwd}
              className="rounded-md bg-charcoal-900 px-4 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
            >
              {savingPwd ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>

        {/* Company & Export Branding */}
        <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-ivory-200 pb-3">
            <ShieldCheck className="h-4 w-4 text-gold-600" />
            <h2 className="text-sm font-semibold text-charcoal-900">Company &amp; System Identity</h2>
          </div>

          <form onSubmit={handleBrandingSave} className="mt-4 space-y-3">
            {brandMessage && (
              <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {brandMessage}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-charcoal-700">Company Name</label>
              <input
                type="text"
                value={branding.company_name}
                disabled={!isAdmin}
                onChange={(e) => setBranding({ ...branding, company_name: e.target.value })}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white disabled:opacity-70"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-charcoal-700">Software Name</label>
              <input
                type="text"
                value={branding.software_name}
                disabled={!isAdmin}
                onChange={(e) => setBranding({ ...branding, software_name: e.target.value })}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white disabled:opacity-70"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-charcoal-700">Subtitle</label>
              <input
                type="text"
                value={branding.subtitle}
                disabled={!isAdmin}
                onChange={(e) => setBranding({ ...branding, subtitle: e.target.value })}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white disabled:opacity-70"
              />
            </div>
            {isAdmin && (
              <button
                type="submit"
                disabled={savingBrand}
                className="rounded-md bg-charcoal-900 px-4 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
              >
                {savingBrand ? "Saving..." : "Save System Details"}
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Database Backups */}
      <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ivory-200 pb-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-gold-600" />
            <div>
              <h2 className="text-sm font-semibold text-charcoal-900">Database Backups</h2>
              <p className="text-xs text-charcoal-500">
                Create full snapshots of all saved Gold Entries and Audit Logs.
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCreateBackup("json")}
                disabled={creatingBackup !== null}
                className="inline-flex items-center gap-1.5 rounded-md bg-charcoal-900 px-3 py-1.5 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingBackup === "json" ? "Creating JSON..." : "Create Full JSON Backup"}
              </button>
              <button
                type="button"
                onClick={() => void handleCreateBackup("xlsx")}
                disabled={creatingBackup !== null}
                className="inline-flex items-center gap-1.5 rounded-md border border-ivory-200 bg-white px-3 py-1.5 text-xs font-semibold text-charcoal-800 hover:bg-ivory-100 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingBackup === "xlsx" ? "Creating Excel..." : "Create Excel Backup"}
              </button>
            </div>
          )}
        </div>

        {backupError && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {backupError}
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-ivory-200 bg-ivory-100 font-semibold uppercase tracking-wider text-charcoal-600">
                <th className="px-3.5 py-2">Filename</th>
                <th className="px-3.5 py-2">Format</th>
                <th className="px-3.5 py-2 text-center">Records</th>
                <th className="px-3.5 py-2 text-right">Size</th>
                <th className="px-3.5 py-2">Created At</th>
                <th className="px-3.5 py-2 text-center">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3.5 py-5 text-center text-charcoal-500">
                    No backups created yet.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id} className="hover:bg-ivory-50">
                    <td className="px-3.5 py-2 font-mono font-medium text-charcoal-900">{b.filename}</td>
                    <td className="px-3.5 py-2 uppercase">{b.format}</td>
                    <td className="px-3.5 py-2 text-center font-mono">{b.record_count}</td>
                    <td className="px-3.5 py-2 text-right font-mono">{formatBytes(b.file_size_bytes)}</td>
                    <td className="px-3.5 py-2 font-mono text-charcoal-600">
                      {formatDateTime(b.created_at)}
                    </td>
                    <td className="px-3.5 py-2 text-center">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => void api.downloadBackup(b.id, b.filename)}
                          className="inline-flex items-center gap-1 rounded border border-ivory-200 bg-white px-2.5 py-1 text-[11px] font-medium text-charcoal-800 hover:bg-ivory-100"
                        >
                          <Download className="h-3 w-3" />
                          Download
                        </button>
                      ) : (
                        <span className="text-charcoal-400">Admin only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employee Management (Admin) */}
      {isAdmin && (
        <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-ivory-200 pb-3">
            <UserPlus className="h-4 w-4 text-gold-600" />
            <h2 className="text-sm font-semibold text-charcoal-900">Employee Accounts</h2>
          </div>

          {userError && (
            <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {userError}
            </div>
          )}

          <form onSubmit={handleCreateUser} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5">
            <input
              type="text"
              placeholder="Username"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              required
              className="rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
            />
            <input
              type="text"
              placeholder="Full Name"
              value={newUser.full_name}
              onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
              required
              className="rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
            />
            <input
              type="password"
              placeholder="Password (min 6)"
              minLength={6}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              required
              className="rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
            />
            <select
              value={newUser.role}
              onChange={(e) =>
                setNewUser({ ...newUser, role: e.target.value as "admin" | "operator" })
              }
              className="rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
            >
              <option value="operator">Operator</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={creatingUser}
              className="rounded-md bg-charcoal-900 px-3 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
            >
              {creatingUser ? "Adding..." : "Add Employee"}
            </button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-ivory-200 bg-ivory-100 font-semibold uppercase tracking-wider text-charcoal-600">
                  <th className="px-3.5 py-2">Username</th>
                  <th className="px-3.5 py-2">Full Name</th>
                  <th className="px-3.5 py-2">Role</th>
                  <th className="px-3.5 py-2">Status</th>
                  <th className="px-3.5 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-ivory-50">
                    <td className="px-3.5 py-2 font-mono font-medium">@{u.username}</td>
                    <td className="px-3.5 py-2">{u.full_name}</td>
                    <td className="px-3.5 py-2 uppercase">{u.role}</td>
                    <td className="px-3.5 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-center">
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => void toggleUserActive(u)}
                          className="inline-flex items-center gap-1 rounded border border-ivory-200 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-ivory-100"
                        >
                          {u.is_active ? (
                            <>
                              <UserX className="h-3 w-3 text-red-600" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3 text-emerald-700" />
                              Activate
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

