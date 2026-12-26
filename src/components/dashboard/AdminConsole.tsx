"use client";

import { useActionState } from "react";
import {
  updateAdminSettingsAction,
  updateUserApprovalAction,
  type ActionFeedbackState,
} from "@/app/dashboard/actions";
import type { AdminSettings, Profile } from "@/types/database";

const initialFeedback: ActionFeedbackState = {};

function UserApprovalRow({
  user,
  currentAdminId,
}: {
  user: Profile;
  currentAdminId: string;
}) {
  const [state, formAction, isPending] = useActionState(
    updateUserApprovalAction,
    initialFeedback
  );

  const isSelf = user.id === currentAdminId;
  const defaultRole = user.role ?? "management";

  const statusBadgeClass =
    user.status === "approved"
      ? "bg-emerald-100 text-emerald-800"
      : user.status === "rejected"
        ? "bg-red-100 text-red-800"
        : "bg-amber-100 text-amber-800";

  return (
    <tr className="border-t border-stone-200 align-top">
      <td className="px-4 py-3 font-mono text-xs text-stone-900">
        {user.username ? `@${user.username}` : "—"}
        {isSelf ? (
          <span className="ml-1.5 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-stone-700">
            You
          </span>
        ) : null}
      </td>
      <td className="px-4 py-3 text-xs text-stone-700">{user.email}</td>
      <td className="px-4 py-3">
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass}`}
        >
          {user.status}
        </span>
      </td>
      <td className="px-4 py-3">
        <form action={formAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="targetUserId" value={user.id} />
          <select
            name="role"
            defaultValue={defaultRole}
            aria-label={`Role for ${user.username ?? user.email}`}
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-900"
          >
            <option value="admin">admin</option>
            <option value="father">father</option>
            <option value="management">management</option>
            <option value="staff">staff</option>
            <option value="worker">worker</option>
          </select>

          <button
            type="submit"
            name="status"
            value="approved"
            disabled={isPending}
            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {user.status === "pending" ? "Accept & Approve" : "Save Role"}
          </button>

          {!isSelf ? (
            <button
              type="submit"
              name="status"
              value="rejected"
              disabled={isPending}
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
            >
              Reject
            </button>
          ) : null}
        </form>
        {state.error ? (
          <p className="mt-1.5 text-xs text-red-700">{state.error}</p>
        ) : null}
        {state.success ? (
          <p className="mt-1.5 text-xs text-emerald-700">{state.success}</p>
        ) : null}
      </td>
    </tr>
  );
}

export function AdminConsole({
  users,
  currentAdminId,
  settings,
  schemaNotice,
}: {
  users: Profile[];
  currentAdminId: string;
  settings: AdminSettings;
  schemaNotice?: string | null;
}) {
  const [settingsState, settingsAction, isSavingSettings] = useActionState(
    updateAdminSettingsAction,
    initialFeedback
  );

  return (
    <div className="space-y-8">
      {schemaNotice ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {schemaNotice}
        </div>
      ) : null}

      {/* Section 1: User Approval & Role Console */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              Admin Console · User Approvals &amp; Roles
            </h1>
            <p className="mt-1 text-xs text-stone-600">
              Strictly restricted to <code>role = &apos;admin&apos;</code>.
              Approve pending users and assign <code>admin</code>,{" "}
              <code>father</code>, <code>management</code>,{" "}
              <code>staff</code>, or <code>worker</code> roles.
            </p>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
            {users.length} total users
          </span>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-stone-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Username</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Role &amp; Action</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-xs text-stone-500"
                  >
                    No user profiles found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <UserApprovalRow
                    key={u.id}
                    user={u}
                    currentAdminId={currentAdminId}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs text-stone-600">
          Note: Approving a user here grants app access once their email is
          verified in Supabase Auth. If an approved user sees{" "}
          <em>&ldquo;Please confirm your email address before signing in.&rdquo;</em>
          , have them click their verification email (or use{" "}
          <strong>Resend Confirmation Email</strong> on Login), or confirm
          them / disable <strong>Confirm email</strong> in Supabase
          Authentication settings.
        </p>
      </section>

      {/* Section 2: System-Wide Admin Settings */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold tracking-tight text-stone-900">
          System-Wide Admin Settings
        </h2>
        <p className="mt-1 text-xs text-stone-600">
          Default labor, transport, copra, and shell rates plus branch-wide
          governance rules.
        </p>

        <form action={settingsAction} className="mt-5 space-y-5">
          {settingsState.error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {settingsState.error}
            </div>
          ) : null}
          {settingsState.success ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
              {settingsState.success}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="default_labor_rate"
                className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
              >
                Default Labor Rate (₹)
              </label>
              <input
                id="default_labor_rate"
                name="default_labor_rate"
                type="number"
                step="0.01"
                min="0"
                required
                defaultValue={settings.default_labor_rate}
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
              />
            </div>

            <div>
              <label
                htmlFor="default_transport_rate"
                className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
              >
                Default Transport Rate (₹)
              </label>
              <input
                id="default_transport_rate"
                name="default_transport_rate"
                type="number"
                step="0.01"
                min="0"
                required
                defaultValue={settings.default_transport_rate}
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
              />
            </div>

            <div>
              <label
                htmlFor="default_copra_rate"
                className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
              >
                Default Copra Market Price (₹ / kg)
              </label>
              <input
                id="default_copra_rate"
                name="default_copra_rate"
                type="number"
                step="0.01"
                min="0"
                required
                defaultValue={settings.default_copra_rate}
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
              />
            </div>

            <div>
              <label
                htmlFor="default_shell_rate"
                className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
              >
                Default Shell Market Price (₹ / kg)
              </label>
              <input
                id="default_shell_rate"
                name="default_shell_rate"
                type="number"
                step="0.01"
                min="0"
                required
                defaultValue={settings.default_shell_rate}
                className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
              />
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-700">
              Copra Making Variable Rates (Defaults)
            </h3>
            <p className="mt-1 text-xs text-stone-600">
              Configurable per-coconut labor, flat driver fee, and husk defaults
              used by the Copra Making calculator (cost = coconut count × rate).
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="vettal_rate_per_1000"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Vettal / Plucking (₹ per coconut)
                </label>
                <input
                  id="vettal_rate_per_1000"
                  name="vettal_rate_per_1000"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.vettal_rate_per_1000 ?? 1}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="uri_aal_rate_per_1000"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Uri aal / Husk Removal (₹ per coconut)
                </label>
                <input
                  id="uri_aal_rate_per_1000"
                  name="uri_aal_rate_per_1000"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.uri_aal_rate_per_1000 ?? 1.02}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="driver_fee"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Driver Fee (₹ flat per trip/lot)
                </label>
                <input
                  id="driver_fee"
                  name="driver_fee"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.driver_fee ?? 200}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="eathu_kooli_rate_per_1000"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Eathu kooli / Hauling (₹ per coconut)
                </label>
                <input
                  id="eathu_kooli_rate_per_1000"
                  name="eathu_kooli_rate_per_1000"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.eathu_kooli_rate_per_1000 ?? 0.27}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="odai_aal_rate_per_1000"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Odai aal / Breaking Labor (₹ per coconut)
                </label>
                <input
                  id="odai_aal_rate_per_1000"
                  name="odai_aal_rate_per_1000"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.odai_aal_rate_per_1000 ?? 0.4}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="default_husk_rate"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Default Husk Price (₹ / husk)
                </label>
                <input
                  id="default_husk_rate"
                  name="default_husk_rate"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.default_husk_rate ?? 0}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="default_ice_cream_shell_price"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Ice Cream Shell Price (₹ / shell)
                </label>
                <input
                  id="default_ice_cream_shell_price"
                  name="default_ice_cream_shell_price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.default_ice_cream_shell_price ?? 8}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="default_reference_copra_rate"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Reference Market Copra Rate (₹ / kg)
                </label>
                <input
                  id="default_reference_copra_rate"
                  name="default_reference_copra_rate"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.default_reference_copra_rate ?? 144}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>

              <div>
                <label
                  htmlFor="default_settlement_copra_rate"
                  className="block text-xs font-semibold text-stone-800"
                >
                  Father Settlement Copra Rate (₹ / kg)
                </label>
                <input
                  id="default_settlement_copra_rate"
                  name="default_settlement_copra_rate"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={settings.default_settlement_copra_rate ?? 140}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="branch_name"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              Active Branch / Yard Name
            </label>
            <input
              id="branch_name"
              name="branch_name"
              type="text"
              required
              defaultValue={settings.branch_name}
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
          </div>

          <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                name="require_dual_approval"
                defaultChecked={settings.require_dual_approval}
                className="h-4 w-4 rounded border-stone-300 text-emerald-700"
              />
              <span className="text-stone-800">
                Require dual approval for high-value rate overrides
              </span>
            </label>

            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                name="allow_manual_rate_override"
                defaultChecked={settings.allow_manual_rate_override}
                className="h-4 w-4 rounded border-stone-300 text-emerald-700"
              />
              <span className="text-stone-800">
                Allow management to override daily settlement rates per lot
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="system_notes"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              Branch &amp; System Rules Notes
            </label>
            <textarea
              id="system_notes"
              name="system_notes"
              rows={3}
              defaultValue={settings.system_notes ?? ""}
              placeholder="System-wide rules, settlement cutoffs, or branch policies..."
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingSettings}
            className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {isSavingSettings ? "Saving Admin Settings..." : "Save Admin Settings"}
          </button>
        </form>
      </section>
    </div>
  );
}
