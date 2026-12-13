import React, { useState } from "react";
import { Building2, Plus } from "lucide-react";
import { api } from "../api";
import { Room } from "../types";

interface Props {
  rooms: Room[];
  onRefresh: () => void;
}

export const ResourcesModule: React.FC<Props> = ({ rooms, onRefresh }) => {
  const [form, setForm] = useState({ code: "", name: "", room_type: "classroom", capacity: 70 });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code || !form.name) return;
    await api.createRoom(form);
    setForm({ code: "", name: "", room_type: "classroom", capacity: 70 });
    onRefresh();
  };

  return (
    <div className="bg-white border border-[#DDD9CC] rounded-lg p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-[#252D32]">Classrooms, Laboratories & Seminar Halls</h2>
        <p className="text-xs text-[#626C73]">Centralized room capacity and overlap prevention.</p>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <input placeholder="Room Code (LH-105)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]" />
        <input placeholder="Room Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4] md:col-span-2" />
        <select value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value })} className="px-2.5 py-1.5 text-xs border border-[#DDD9CC] rounded bg-[#FFFCF4]">
          <option value="classroom">Classroom</option>
          <option value="laboratory">Laboratory</option>
          <option value="seminar_hall">Seminar Hall</option>
        </select>
        <button type="submit" className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-[#8EA7C3] text-white text-xs font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add Room
        </button>
      </form>

      <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
        {rooms.map((r) => (
          <div key={r.id} className="border border-[#DDD9CC] rounded-md p-3 bg-[#FFFCF4]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-[#252D32]">{r.code}</span>
              <Building2 className="w-4 h-4 text-[#8EA7C3]" />
            </div>
            <div className="text-xs text-[#626C73] mt-0.5">{r.name}</div>
            <div className="flex items-center justify-between mt-2 text-xs">
              <span className="capitalize px-2 py-0.5 rounded bg-[#8EA7C3]/20 text-[#252D32] font-medium">
                {r.room_type.replace("_", " ")}
              </span>
              <span className="tabular-nums text-[#626C73]">Cap: {r.capacity}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
