import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Database, HardDrive, Upload, Activity, Clock, Play, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiService } from '../../services/api.service';
import { API_ENDPOINTS } from '../../services/api.config';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'usage' | 'schedule';
}

interface UsageStats {
  company_name: string;
  plan_name: string;
  metrics: {
    storage: { used: number; total: number; unit: string };
    uploads: { used: number; total: number };
    queries: { used: number; total: number };
  };
}

interface SyncSchedule {
  id: number;
  user_id: number;
  session_id: string;
  connection_id: number | null;
  schedule_times: string[];
  timezone: string;
  is_active: boolean;
  last_run_at?: string | null;
  next_run_at?: string | null;
  last_status?: string | null;
  last_error?: string | null;
}

const DEFAULT_TIME_SLOTS = ['09:00', '21:00', '13:00', '17:00', '06:00', '23:00'];

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, initialTab = 'usage' }) => {
  const [activeTab, setActiveTab] = useState<'usage' | 'schedule'>(initialTab);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync Schedule state
  const [syncScheduleEnabled, setSyncScheduleEnabled] = useState<boolean>(false);
  const [existingSchedule, setExistingSchedule] = useState<SyncSchedule | null>(null);
  const [scheduleTimes, setScheduleTimes] = useState<string[]>(['09:00']);
  const [timezone, setTimezone] = useState<string>('Asia/Kolkata');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [scheduleLoading, setScheduleLoading] = useState<boolean>(false);
  const [savingSchedule, setSavingSchedule] = useState<boolean>(false);
  const [runningNow, setRunningNow] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      fetchUsageStats();
      checkSyncScheduleAccess();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !syncScheduleEnabled || activeTab !== 'schedule') return;
    const interval = setInterval(() => {
      fetchSyncSchedule(true);
    }, 10000);
    return () => clearInterval(interval);
  }, [isOpen, syncScheduleEnabled, activeTab]);

  const checkSyncScheduleAccess = async () => {
    const sessionId = localStorage.getItem('DAgent_session_id');
    if (!sessionId) {
      setSyncScheduleEnabled(false);
      setActiveTab('usage');
      return;
    }
    try {
      const res = await apiService.get(
        `${API_ENDPOINTS.SYNC_SCHEDULES.ACCESS}?session_id=${encodeURIComponent(sessionId)}`
      ) as any;
      const enabled = Boolean(res?.enabled);
      setSyncScheduleEnabled(enabled);
      if (enabled) {
        await fetchSyncSchedule(false);
      } else {
        setActiveTab('usage');
      }
    } catch {
      setSyncScheduleEnabled(false);
      setActiveTab('usage');
    }
  };

  const fetchUsageStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const userId = localStorage.getItem('DAgent_user_id') || '1';
      const response = await apiService.get(`${API_ENDPOINTS.USER.USAGE_STATS}?user_id=${userId}`) as any;
      if (response && response.usage_stats) {
        setStats(response.usage_stats);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load usage stats');
    } finally {
      setLoading(false);
    }
  };

  const fetchSyncSchedule = async (silent: boolean = false) => {
    const userId = localStorage.getItem('DAgent_user_id');
    const sessionId = localStorage.getItem('DAgent_session_id');
    if (!userId || !sessionId) return;

    if (!silent) setScheduleLoading(true);
    try {
      const res = await apiService.get(
        `${API_ENDPOINTS.SYNC_SCHEDULES.BASE}?user_id=${userId}&session_id=${encodeURIComponent(sessionId)}`
      ) as any;
      const list: SyncSchedule[] = res?.data || [];
      if (list.length > 0) {
        const first = list[0];
        setExistingSchedule(first);
        if (!silent) {
          setScheduleTimes(first.schedule_times?.length ? first.schedule_times : ['09:00']);
          setTimezone(first.timezone || 'Asia/Kolkata');
          setIsActive(Boolean(first.is_active));
        }
      } else {
        setExistingSchedule(null);
        if (!silent) {
          setScheduleTimes(['09:00']);
          setTimezone('Asia/Kolkata');
          setIsActive(true);
        }
      }
    } catch (err: any) {
      if (!silent) console.error('Failed to load sync schedule:', err);
    } finally {
      if (!silent) setScheduleLoading(false);
    }
  };

  const handleFrequencyChange = (count: number) => {
    const clamped = Math.max(1, Math.min(6, count));
    setScheduleTimes((prev) => {
      if (clamped <= prev.length) {
        return prev.slice(0, clamped);
      }
      const next = [...prev];
      while (next.length < clamped) {
        const candidate = DEFAULT_TIME_SLOTS.find((t) => !next.includes(t)) || '12:00';
        next.push(candidate);
      }
      return next;
    });
  };

  const handleTimeChange = (idx: number, value: string) => {
    setScheduleTimes((prev) => prev.map((t, i) => (i === idx ? value : t)));
  };

  const handleSaveSchedule = async () => {
    const userId = localStorage.getItem('DAgent_user_id');
    const sessionId = localStorage.getItem('DAgent_session_id');
    if (!userId || !sessionId) {
      toast.error('Select an active workspace first');
      return;
    }

    setSavingSchedule(true);
    try {
      if (existingSchedule) {
        const res = await apiService.put(`${API_ENDPOINTS.SYNC_SCHEDULES.BASE}/${existingSchedule.id}`, {
          schedule_times: scheduleTimes,
          timezone,
          is_active: isActive,
        }) as any;
        setExistingSchedule(res?.data || existingSchedule);
        toast.success('Sync schedule updated');
      } else {
        const res = await apiService.post(API_ENDPOINTS.SYNC_SCHEDULES.BASE, {
          user_id: Number(userId),
          session_id: sessionId,
          connection_id: null,
          schedule_times: scheduleTimes,
          timezone,
          is_active: isActive,
        }) as any;
        setExistingSchedule(res?.data || null);
        toast.success('Sync schedule created');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = async () => {
    if (!existingSchedule) return;
    setSavingSchedule(true);
    try {
      await apiService.delete(`${API_ENDPOINTS.SYNC_SCHEDULES.BASE}/${existingSchedule.id}`);
      setExistingSchedule(null);
      setScheduleTimes(['09:00']);
      setIsActive(true);
      toast.success('Sync schedule deleted');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleRunNow = async () => {
    if (!existingSchedule) return;
    setRunningNow(true);
    try {
      const res = await apiService.post(
        `${API_ENDPOINTS.SYNC_SCHEDULES.BASE}/${existingSchedule.id}/run-now`,
        { async: false }
      ) as any;
      toast.success(`Sync finished (${res?.status || 'done'})`);
      await fetchSyncSchedule();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to run sync');
    } finally {
      setRunningNow(false);
    }
  };

  const renderProgressBar = (used: number, total: number, label: string, icon: React.ReactNode, unit: string = '') => {
    const isUnlimited = total === -1 || total === 0;
    const percent = isUnlimited ? 0 : Math.min((used / total) * 100, 100);

    return (
      <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
        <div className="flex justify-between items-center mb-2">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
            {icon}
            {label}
          </div>
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            {isUnlimited ? (
              <>{used} {unit} Used / Unlimited</>
            ) : (
              <>{used} {unit} / {total} {unit}</>
            )}
          </span>
        </div>

        {!isUnlimited && (
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className={`h-2.5 rounded-full ${percent > 90 ? 'bg-red-500' : percent > 75 ? 'bg-yellow-500' : 'bg-blue-500'
                }`}
            ></motion.div>
          </div>
        )}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xl z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
              {activeTab === 'schedule' ? (
                <div className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-white">
                  <Clock className="w-4 h-4 text-blue-500" />
                  Sync Scheduler
                </div>
              ) : (
                <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                  Plan & Usage
                </h2>
              )}
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[75vh] overflow-y-auto">
              {activeTab === 'usage' ? (
                loading ? (
                  <div className="flex justify-center items-center h-48">
                    <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : error ? (
                  <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 p-4 rounded-lg border border-red-200 dark:border-red-500/20 text-center">
                    {error}
                  </div>
                ) : stats ? (
                  <div className="space-y-6">
                    <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl p-5 text-white shadow-lg">
                      <h3 className="text-sm font-medium text-blue-100 uppercase tracking-wider mb-1">Current Plan</h3>
                      <div className="text-2xl font-bold mb-1">{stats.plan_name}</div>
                      <div className="text-sm text-blue-100 flex items-center gap-1.5">
                        <Database className="w-4 h-4" /> {stats.company_name}
                      </div>
                    </div>

                    <div className="space-y-4">
                      {renderProgressBar(
                        stats.metrics.storage.used,
                        stats.metrics.storage.total,
                        "Data Storage",
                        <HardDrive className="w-4 h-4 text-blue-500" />,
                        stats.metrics.storage.unit
                      )}

                      {renderProgressBar(
                        stats.metrics.uploads.used,
                        stats.metrics.uploads.total,
                        "Daily Uploads",
                        <Upload className="w-4 h-4 text-green-500" />
                      )}

                      {renderProgressBar(
                        stats.metrics.queries.used,
                        stats.metrics.queries.total,
                        "Daily Queries",
                        <Activity className="w-4 h-4 text-purple-500" />
                      )}
                    </div>
                  </div>
                ) : null
              ) : scheduleLoading ? (
                <div className="flex justify-center items-center h-48">
                  <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
                    <div>
                      <div className="text-sm font-medium text-gray-900 dark:text-white">Auto Sync</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">
                        Updates data, summaries &amp; charts
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsActive((v) => !v)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isActive ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                        }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isActive ? 'translate-x-6' : 'translate-x-1'
                          }`}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                        Times per day
                      </label>
                      <select
                        value={scheduleTimes.length}
                        onChange={(e) => handleFrequencyChange(Number(e.target.value))}
                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'time' : 'times'} / day
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                        Timezone
                      </label>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                        <option value="UTC">UTC</option>
                        <option value="America/New_York">America/New_York</option>
                        <option value="Europe/London">Europe/London</option>
                      </select>
                    </div> */}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Run Times
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {scheduleTimes.map((timeVal, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-3 py-2"
                        >
                          <input
                            type="time"
                            value={timeVal}
                            onChange={(e) => handleTimeChange(idx, e.target.value)}
                            className="w-full bg-transparent text-sm text-gray-900 dark:text-white focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {existingSchedule && (
                    <div className="rounded-lg bg-gray-50 dark:bg-gray-800/40 p-3 text-xs text-gray-600 dark:text-gray-400 space-y-1 border border-gray-100 dark:border-gray-800">
                      <div className="flex justify-between">
                        <span>Last Status:</span>
                        <span className="font-medium text-gray-900 dark:text-gray-200">
                          {existingSchedule.last_status || 'Not run yet'}
                        </span>
                      </div>
                      {existingSchedule.next_run_at && (
                        <div className="flex justify-between">
                          <span>Next Run:</span>
                          <span className="font-medium text-gray-900 dark:text-gray-200">
                            {new Date(existingSchedule.next_run_at).toLocaleString(undefined, {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveSchedule}
                      disabled={savingSchedule}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      {savingSchedule ? 'Saving...' : existingSchedule ? 'Update Schedule' : 'Save Schedule'}
                    </button>

                    {existingSchedule && (
                      <>
                        <button
                          type="button"
                          onClick={handleRunNow}
                          disabled={runningNow}
                          title="Run sync now"
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 transition-colors"
                        >
                          <Play className="w-4 h-4" />
                          {runningNow ? 'Running...' : 'Run'}
                        </button>
                        {/* <button
                          type="button"
                          onClick={handleDeleteSchedule}
                          disabled={savingSchedule}
                          title="Delete schedule"
                          className="inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-50 p-2.5 text-red-600 dark:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button> */}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};