import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Flame,
  Clock,
  Target,
  BookOpen,
  AlertTriangle,
  Calendar,
  FileText,
  HelpCircle,
  Code2,
  ArrowRight,
  BotMessageSquare,
  Timer,
  CheckCircle2,
  TrendingUp,
  Search,
  Loader2,
  CheckSquare,
} from 'lucide-react';
import { api } from '../../api/client';
import { DashboardData } from '../../types';
import { StatCard } from '../common/StatCard';
import { NavTab } from '../common/Sidebar';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [topicInput, setTopicInput] = useState('');
  const [discoveringTopics, setDiscoveringTopics] = useState(false);
  const [savingTopics, setSavingTopics] = useState(false);
  const [learningPath, setLearningPath] = useState<{ subject: string; overview: string; examTopics: { name: string; description: string; difficulty: string; priority: string }[]; completeTopics: { name: string; description: string; difficulty: string; priority: string }[] } | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicNotice, setTopicNotice] = useState('');

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.getDashboard();
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleDiscoverTopics = async () => {
    const topic = topicInput.trim();
    if (!topic || discoveringTopics) return;
    try {
      setDiscoveringTopics(true);
      setTopicNotice('');
      setSelectedTopics([]);
      const result = await api.generateLearningPath(topic);
      setLearningPath(result);
    } catch (err: any) {
      setTopicNotice(err?.message || 'Unable to generate topics. Please try again.');
    } finally {
      setDiscoveringTopics(false);
    }
  };

  const toggleLearningTopic = (name: string) => {
    setSelectedTopics((current) => current.includes(name) ? current.filter((x) => x !== name) : [...current, name]);
  };

  const handleSaveLearningTopics = async () => {
    if (!learningPath || selectedTopics.length === 0 || savingTopics) return;
    try {
      setSavingTopics(true);
      const result = await api.saveLearningTopics(learningPath.subject, selectedTopics);
      setTopicNotice(result.notes.length > 0
        ? `${result.notes.length} study note(s) saved successfully and the selected topics were added to your subject syllabus.${result.noteGenerationWarning ? ` ${result.noteGenerationWarning}` : ''}`
        : `Selected topics were added to your subject syllabus, but no new study notes were created. ${result.noteGenerationWarning || 'Please retry note generation.'}`);
    } catch (err: any) {
      setTopicNotice(err?.message || 'Unable to save selected topics.');
    } finally {
      setSavingTopics(false);
    }
  };


  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-xs text-slate-400">Loading your academic dashboard...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-xs text-rose-300">
          <p className="font-semibold">Unable to load dashboard data</p>
          <p className="mt-1">{error}</p>
          <button
            onClick={fetchDashboard}
            className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-white font-medium hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { stats, user, profile } = data;

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* GREETING & QUICK LAUNCH BANNER */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-500/20 bg-gradient-to-r from-indigo-950/60 via-slate-900/80 to-slate-900/60 p-6 backdrop-blur-xl shadow-xl">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{profile?.branch || 'Computer Science'} • {profile?.yearOfStudy || '3rd Year'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {data.greeting}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Target Career: <span className="text-white font-medium">{profile?.targetCareer || 'Software Engineer'}</span> | Goal: <span className="text-white font-medium">{profile?.primaryGoal || 'Placement Prep'}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigate('tutor')}
              className="flex items-center space-x-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
            >
              <BotMessageSquare className="h-4 w-4" />
              <span>Ask StudyMate AI</span>
            </button>

            <button
              onClick={() => onNavigate('sessions')}
              className="flex items-center space-x-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-all cursor-pointer"
            >
              <Timer className="h-4 w-4 text-amber-400" />
              <span>Start Focus Session</span>
            </button>
          </div>
        </div>
      </div>



      {/* TOPIC-FIRST LEARNING HUB */}
      <section className="rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/50 via-slate-900/80 to-slate-900/70 p-5 sm:p-6 shadow-xl">
        <div className="flex items-start gap-3 mb-4">
          <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-300"><BookOpen className="h-5 w-5" /></div>
          <div>
            <h3 className="text-lg font-bold text-white">What do you want to study today?</h3>
            <p className="mt-1 text-xs text-slate-400">Enter a subject or topic. StudyMate separates university exam preparation from a complete beginner-to-advanced learning path.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input value={topicInput} onChange={(e) => setTopicInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void handleDiscoverTopics(); }} placeholder="Example: Operating Systems, Deadlocks, Python, VLSI..." className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500" />
          <button onClick={() => void handleDiscoverTopics()} disabled={!topicInput.trim() || discoveringTopics} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50">
            {discoveringTopics ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{discoveringTopics ? 'Finding topics...' : 'Find important topics'}
          </button>
        </div>
        {topicNotice && <p className="mt-3 rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-3 text-xs text-indigo-200">{topicNotice}</p>}
        {learningPath && <div className="mt-5 space-y-4">
          <div><h4 className="font-bold text-white">{learningPath.subject}</h4><p className="mt-1 text-xs leading-6 text-slate-400">{learningPath.overview}</p></div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[{ title: 'University exam-focused topics', subtitle: 'High-yield concepts and exam preparation', items: learningPath.examTopics, accent: 'text-amber-300' }, { title: 'Complete learning path', subtitle: 'Prerequisites through advanced understanding', items: learningPath.completeTopics, accent: 'text-emerald-300' }].map((group) => (
              <div key={group.title} className="rounded-2xl border border-slate-700/80 bg-slate-950/55 p-4">
                <h4 className={`text-sm font-bold ${group.accent}`}>{group.title}</h4><p className="mt-1 mb-3 text-[11px] text-slate-500">{group.subtitle}</p>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {group.items.map((item) => <label key={`${group.title}-${item.name}`} className="flex cursor-pointer gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 hover:border-indigo-500/40">
                    <input type="checkbox" checked={selectedTopics.includes(item.name)} onChange={() => toggleLearningTopic(item.name)} className="mt-1 h-4 w-4 accent-indigo-500" />
                    <span className="min-w-0"><span className="block text-xs font-semibold text-slate-100">{item.name}</span><span className="mt-1 block text-[11px] leading-5 text-slate-400">{item.description}</span><span className="mt-1 block text-[10px] text-slate-500">{item.difficulty} • {item.priority} priority</span></span>
                  </label>)}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-800 pt-4">
            <p className="text-xs text-slate-400">{selectedTopics.length} topic(s) selected. Selected topics will be added to your Subjects, Notes, Planner and Quiz topic choices.</p>
            <button onClick={() => void handleSaveLearningTopics()} disabled={selectedTopics.length === 0 || savingTopics} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
              {savingTopics ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}{savingTopics ? 'Saving topics and notes...' : 'Save selected topics & create notes'}
            </button>
          </div>
        </div>}
      </section>

            {/* CORE STATS GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Daily Study Streak"
          value={`${stats.streak} Days`}
          subtitle={`Target: ${profile?.dailyStudyTargetMinutes || 120}m / day`}
          icon={<Flame className="h-5 w-5 fill-amber-400 text-amber-400" />}
          trend={{ value: 'Active', isPositive: true }}
          onClick={() => onNavigate('progress')}
        />

        <StatCard
          title="Study Time Today"
          value={`${stats.todayMinutes} mins`}
          subtitle={`${Math.max(0, (profile?.dailyStudyTargetMinutes || 120) - stats.todayMinutes)}m left for goal`}
          icon={<Clock className="h-5 w-5 text-indigo-400" />}
          trend={{
            value: `${Math.round((stats.todayMinutes / (profile?.dailyStudyTargetMinutes || 120)) * 100)}%`,
            isPositive: stats.todayMinutes >= (profile?.dailyStudyTargetMinutes || 120),
          }}
          onClick={() => onNavigate('sessions')}
        />

        <StatCard
          title="Weekly Target Goal"
          value={`${stats.weeklyMinutes} / ${stats.weeklyTargetMinutes}m`}
          subtitle={`${stats.weeklyGoalProgress}% of weekly target`}
          icon={<Target className="h-5 w-5 text-cyan-400" />}
          trend={{
            value: `${stats.weeklyGoalProgress}%`,
            isPositive: stats.weeklyGoalProgress >= 50,
          }}
          onClick={() => onNavigate('planner')}
        />

        <StatCard
          title="DSA Problems Solved"
          value={`${stats.dsaSolvedCount} / ${stats.totalDsaProblems}`}
          subtitle={`${Math.round((stats.dsaSolvedCount / stats.totalDsaProblems) * 100)}% Curriculum Covered`}
          icon={<Code2 className="h-5 w-5 text-emerald-400" />}
          trend={{ value: 'LeetCode Style', isPositive: true }}
          onClick={() => onNavigate('dsa')}
        />
      </div>

      {/* 2-COLUMN MAIN CONTENT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT 2 COLUMNS: Today's Tasks & Subject Progress */}
        <div className="lg:col-span-2 space-y-6">
          {/* SUBJECTS & SYLLABUS OVERVIEW */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800/80">
              <div className="flex items-center space-x-2">
                <BookOpen className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Enrolled Subjects Progress</h3>
              </div>
              <button
                onClick={() => onNavigate('subjects')}
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center space-x-1"
              >
                <span>Manage Subjects</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {data.subjects.map((subj) => (
                <div
                  key={subj.id}
                  onClick={() => onNavigate('subjects')}
                  className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-slate-700 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white truncate max-w-[170px]">{subj.name}</span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {subj.code}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                    <span>Syllabus Covered</span>
                    <span className="font-semibold text-indigo-400">{subj.progress}%</span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all"
                      style={{ width: `${subj.progress}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between mt-2.5 text-[10px] text-slate-400">
                    <span>{subj.topics.length} Key Topics</span>
                    <span className="text-amber-400">Exam: {subj.examDate}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: AI Recommendations, Upcoming Exams & Weak Areas */}
        <div className="space-y-6">
          {/* AI RECOMMENDATIONS CARD */}
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/40 to-slate-900/80 p-5 backdrop-blur-md">
            <div className="flex items-center space-x-2 pb-3 mb-3 border-b border-indigo-500/20">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-bold text-white">StudyMate AI Insights</h3>
            </div>

            <div className="space-y-2.5">
              {data.recommendations.map((rec, idx) => (
                <div key={idx} className="flex items-start space-x-2.5 text-xs text-indigo-200">
                  <div className="h-1.5 w-1.5 rounded-full bg-indigo-400 flex-shrink-0 mt-1.5" />
                  <p className="leading-relaxed">{rec}</p>
                </div>
              ))}
            </div>
          </div>

          {/* UPCOMING EXAMS COUNTDOWN */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80">
              <div className="flex items-center space-x-2">
                <Calendar className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Exam Countdowns</h3>
              </div>
            </div>

            <div className="space-y-2.5">
              {data.upcomingExams.map((exam, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-800/80 bg-slate-950/70"
                >
                  <div>
                    <p className="text-xs font-semibold text-white">{exam.subjectName}</p>
                    <p className="text-[10px] text-slate-400 font-mono">{exam.examDate}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        exam.daysLeft <= 14
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {exam.daysLeft} days left
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* WEAK AREAS / DIAGNOSTICS */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-bold text-white">Diagnosed Weak Areas</h3>
              </div>
              <button
                onClick={() => onNavigate('quizzes')}
                className="text-[11px] text-indigo-400 hover:text-indigo-300"
              >
                Take Quiz
              </button>
            </div>

            <div className="space-y-2">
              {data.weakAreas.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-rose-500/15 bg-rose-500/5 text-xs"
                >
                  <span className="text-slate-300 truncate max-w-[180px]">{w.topic}</span>
                  <span className="text-[10px] font-semibold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded">
                    {w.count} missed
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
