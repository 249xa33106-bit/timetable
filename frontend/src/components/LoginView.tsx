import React, { useState } from "react";
import { Lock } from "lucide-react";

interface Props {
  onLogin: (user: { name: string; role: string }) => void;
}

export const LoginView: React.FC<Props> = ({ onLogin }) => {
  const [name, setName] = useState("Timetable Coordinator");
  const [role, setRole] = useState("Timetable Coordinator");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !password.trim()) {
      setError("Please enter your institutional ID/name and password.");
      return;
    }
    onLogin({ name: name.trim(), role });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-6 space-y-5">
        <div className="flex items-center gap-3">
          <img src="/gprec-logo.png" alt="GPREC" className="w-10 h-10 object-contain rounded" />
          <div>
            <h1 className="font-heading font-extrabold text-lg text-[var(--text-primary)]">CHRONORA</h1>
            <p className="text-xs text-[var(--text-secondary)]">G. Pulla Reddy Engineering College (Autonomous)</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            >
              <option value="Principal">Principal</option>
              <option value="HOD">HOD</option>
              <option value="Timetable Coordinator">Timetable Coordinator</option>
              <option value="Faculty">Faculty</option>
              <option value="Student">Student</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Institutional ID / Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. S. Shabana"
              className="w-full px-3 py-2 text-xs border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3 py-2 text-xs border border-[var(--border-subtle)] rounded-md bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            />
          </div>

          {error && <div className="text-xs text-[#B83D3D] font-medium">{error}</div>}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[var(--brand-orange)] text-white text-xs font-bold hover:opacity-95 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            Sign In to CHRONORA
          </button>
        </form>
      </div>
    </div>
  );
};
