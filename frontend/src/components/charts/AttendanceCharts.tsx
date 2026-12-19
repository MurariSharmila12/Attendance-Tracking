import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export const AttendanceTrendChart: React.FC<{
  data: Array<{ label: string; attendance_percentage: number | null; present: number; absent: number; late: number }>;
}> = ({ data }) => {
  const chartData = data.map((d) => ({ ...d, pct: d.attendance_percentage ?? 0 }));
  return (
    <div className="h-[270px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2563EB" stopOpacity={0.24} />
              <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} unit="%" />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E2E8F0',
              borderRadius: 10,
              fontSize: 12,
            }}
            formatter={(val: number) => [`${val.toFixed(1)}%`, 'Attendance']}
          />
          <Area
            type="monotone"
            dataKey="pct"
            stroke="#2563EB"
            strokeWidth={2.4}
            fillOpacity={1}
            fill="url(#attGrad)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const TodayDonutChart: React.FC<{
  overview: {
    present: number;
    absent: number;
    late: number;
    on_leave: number;
    unmarked: number;
    total: number;
  };
}> = ({ overview }) => {
  const slices = [
    { name: 'Present', value: overview.present, color: '#16A34A' },
    { name: 'Absent', value: overview.absent, color: '#DC2626' },
    { name: 'Late', value: overview.late, color: '#D97706' },
    { name: 'Approved Leave', value: overview.on_leave, color: '#2563EB' },
    { name: 'Unmarked', value: overview.unmarked, color: '#94A3B8' },
  ].filter((s) => s.value > 0);

  const safeData = slices.length ? slices : [{ name: 'No Data', value: 1, color: '#E2E8F0' }];

  return (
    <div className="relative h-[270px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={safeData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={62}
            outerRadius={90}
            paddingAngle={2}
            isAnimationActive={false}
          >
            {safeData.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E2E8F0',
              borderRadius: 10,
              fontSize: 12,
            }}
          />
          <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-8">
        <span className="text-2xl font-bold text-ink tabular-nums">{overview.total}</span>
        <span className="text-[11px] font-medium text-muted">Eligible</span>
      </div>
    </div>
  );
};

export const BatchComparisonChart: React.FC<{
  batches: Array<{ batch_id: number; batch_name: string; attendance_percentage: number | null }>;
  onSelectBatch?: (batchId: number) => void;
}> = ({ batches, onSelectBatch }) => {
  const data = batches.slice(0, 8).map((b) => ({
    ...b,
    pct: b.attendance_percentage ?? 0,
  }));

  return (
    <div className="h-[270px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
          <YAxis
            type="category"
            dataKey="batch_name"
            width={135}
            tick={{ fontSize: 11, fill: '#172033' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FFFFFF',
              borderColor: '#E2E8F0',
              borderRadius: 10,
              fontSize: 12,
            }}
            formatter={(val: number) => [`${val.toFixed(2)}%`, 'Attendance']}
          />
          <Bar
            dataKey="pct"
            fill="#142D50"
            radius={[0, 6, 6, 0]}
            barSize={18}
            isAnimationActive={false}
            className={onSelectBatch ? 'cursor-pointer' : ''}
            onClick={(entry) => onSelectBatch && entry?.batch_id && onSelectBatch(entry.batch_id)}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const MonthlyStackedChart: React.FC<{
  data: Array<{ week: string; present: number; absent: number; late: number; on_leave: number }>;
}> = ({ data }) => (
  <div className="h-[270px] w-full">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
        <Tooltip
          contentStyle={{
            backgroundColor: '#FFFFFF',
            borderColor: '#E2E8F0',
            borderRadius: 10,
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
        <Bar dataKey="present" name="Present" stackId="a" fill="#16A34A" radius={[0, 0, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="late" name="Late" stackId="a" fill="#D97706" isAnimationActive={false} />
        <Bar dataKey="on_leave" name="Approved Leave" stackId="a" fill="#2563EB" isAnimationActive={false} />
        <Bar dataKey="absent" name="Absent" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  </div>
);
