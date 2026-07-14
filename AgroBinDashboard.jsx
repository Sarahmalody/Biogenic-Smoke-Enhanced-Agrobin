import React, { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, ResponsiveContainer, YAxis } from "recharts";
import { Thermometer, Droplets, Sprout, Radio, RefreshCw } from "lucide-react";

// ---------------------------------------------------------------------------
// Mock of the backend Python monitor's decision logic. Replace this function
// with a real fetch() call to your FastAPI/Flask endpoint — see the
// integration notes below the component.
// ---------------------------------------------------------------------------
function simulateBackendTick(prevState) {
  const { temperature, moisture, maturation } = prevState;

  const nextTemp = clamp(temperature + randWalk(2.5), 15, 70);
  const nextMoisture = clamp(moisture + randWalk(3), 10, 90);

  const tempOptimal = nextTemp >= 40 && nextTemp <= 65;
  const moistureOptimal = nextMoisture >= 45 && nextMoisture <= 60;

  let delta = 0.4;
  if (tempOptimal && moistureOptimal) delta = 1.6;
  else if (tempOptimal || moistureOptimal) delta = 0.8;

  const nextMaturation = clamp(maturation + delta, 0, 100);

  let status = "MONITORING";
  if (nextMaturation >= 100) status = "BIO-MANURE READY";
  else if (!tempOptimal && !moistureOptimal) status = "OUT OF RANGE";

  return {
    temperature: round1(nextTemp),
    moisture: round1(nextMoisture),
    maturation: round1(nextMaturation),
    status,
  };
}

function randWalk(mag) {
  return (Math.random() - 0.5) * 2 * mag;
}
function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}
function round1(v) {
  return Math.round(v * 10) / 10;
}
function timestamp() {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

const STATUS_STYLES = {
  MONITORING: { dot: "bg-blue-500", text: "text-blue-700", bg: "bg-blue-50", ring: "ring-blue-100" },
  "OUT OF RANGE": { dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50", ring: "ring-amber-100" },
  "BIO-MANURE READY": { dot: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50", ring: "ring-emerald-100" },
};

function Sparkline({ data, dataKey, color }) {
  const chartData = data.map((v, i) => ({ i, v }));
  return (
    <ResponsiveContainer width="100%" height={48}>
      <LineChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <YAxis hide domain={["dataMin - 2", "dataMax + 2"]} />
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

function MaturationRing({ value }) {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const color = value >= 100 ? "#10b981" : value >= 60 ? "#3b82f6" : "#94a3b8";

  return (
    <div className="relative flex items-center justify-center w-44 h-44 mx-auto">
      <svg width="176" height="176" viewBox="0 0 176 176" className="-rotate-90">
        <circle cx="88" cy="88" r={radius} fill="none" stroke="#eef1f4" strokeWidth="14" />
        <circle
          cx="88"
          cy="88"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.6s ease, stroke 0.6s ease" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-4xl font-semibold text-gray-900 tabular-nums">{value.toFixed(0)}%</span>
        <span className="text-xs font-medium text-gray-400 tracking-wide mt-1">MATURATION</span>
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, unit, color, sparkData, sparkColor }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
            <Icon size={16} className="text-white" />
          </div>
          <span className="text-sm font-medium text-gray-500">{label}</span>
        </div>
      </div>
      <div className="flex items-end gap-1 mb-2">
        <span className="text-3xl font-semibold text-gray-900 tabular-nums">{value}</span>
        <span className="text-sm text-gray-400 mb-1">{unit}</span>
      </div>
      <Sparkline data={sparkData} color={sparkColor} />
    </div>
  );
}

export default function AgroBinDashboard() {
  const [state, setState] = useState({ temperature: 28, moisture: 40, maturation: 0, status: "MONITORING" });
  const [running, setRunning] = useState(false);
  const [tempHistory, setTempHistory] = useState([28]);
  const [moistureHistory, setMoistureHistory] = useState([40]);
  const [log, setLog] = useState([{ t: timestamp(), msg: "System initialized. Awaiting sensor data." }]);
  const intervalRef = useRef(null);

  const tick = useCallback(() => {
    setState((prev) => {
      const next = simulateBackendTick(prev);
      setTempHistory((h) => [...h.slice(-19), next.temperature]);
      setMoistureHistory((h) => [...h.slice(-19), next.moisture]);
      setLog((l) => [
        { t: timestamp(), msg: `Temp ${next.temperature}°C, Moisture ${next.moisture}% → ${next.status}` },
        ...l.slice(0, 24),
      ]);
      return next;
    });
  }, []);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(tick, 1200);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [running, tick]);

  useEffect(() => {
    if (state.maturation >= 100 && running) {
      setRunning(false);
    }
  }, [state.maturation, running]);

  const statusStyle = STATUS_STYLES[state.status];

  const handleToggle = () => {
    if (state.maturation >= 100) {
      // reset
      setState({ temperature: 28, moisture: 40, maturation: 0, status: "MONITORING" });
      setTempHistory([28]);
      setMoistureHistory([40]);
      setLog([{ t: timestamp(), msg: "Cycle reset. Awaiting sensor data." }]);
      setRunning(false);
      return;
    }
    setRunning((r) => !r);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gray-900 flex items-center justify-center">
              <Sprout size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">AgroBin</h1>
              <p className="text-sm text-gray-400">IoT telemetry monitor</p>
            </div>
          </div>

          <div className={`flex items-center gap-2 px-4 py-2 rounded-full ring-1 ${statusStyle.bg} ${statusStyle.ring}`}>
            <span className={`w-2 h-2 rounded-full ${statusStyle.dot} ${running ? "animate-pulse" : ""}`} />
            <span className={`text-sm font-medium ${statusStyle.text}`}>{state.status}</span>
          </div>
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Maturation ring card */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm flex flex-col items-center justify-center">
            <MaturationRing value={state.maturation} />
            <button
              onClick={handleToggle}
              className={`mt-6 w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition
                ${running ? "bg-gray-900 text-white hover:bg-gray-800" : "bg-gray-900 text-white hover:bg-gray-800"}`}
            >
              <RefreshCw size={15} className={running ? "animate-spin" : ""} />
              {state.maturation >= 100 ? "Reset cycle" : running ? "Pause simulation" : "Simulate data"}
            </button>
          </div>

          {/* Metric cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:col-span-2 gap-5">
            <MetricCard
              icon={Thermometer}
              label="Temperature"
              value={state.temperature}
              unit="°C"
              color="bg-orange-500"
              sparkData={tempHistory}
              sparkColor="#f97316"
            />
            <MetricCard
              icon={Droplets}
              label="Moisture"
              value={state.moisture}
              unit="%"
              color="bg-blue-500"
              sparkData={moistureHistory}
              sparkColor="#3b82f6"
            />

            {/* Live log */}
            <div className="sm:col-span-2 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <Radio size={14} className="text-gray-400" />
                <span className="text-sm font-medium text-gray-500">Live sensor log</span>
              </div>
              <div className="bg-gray-900 rounded-xl p-4 h-40 overflow-y-auto font-mono text-xs leading-relaxed">
                {log.map((entry, i) => (
                  <div key={i} className="text-gray-300">
                    <span className="text-emerald-400">{entry.t}</span>
                    <span className="text-gray-500"> — </span>
                    <span>{entry.msg}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
