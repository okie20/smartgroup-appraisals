import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Save,
  Send,
  AlertTriangle,
  ShieldCheck,
  Lock,
  Users,
  Star,
  Trophy,
  MessageSquare,
  ChevronRight,
  Info,
} from 'lucide-react';
import { Person, AppraisalSubmission, RelationshipType, PerformanceRatingItem, isPersonSupervisor } from '../types';
import { loadPerformanceRatings, loadSupervisorRatings } from '../data/performanceRatings';
import { getKpisForRole, RoleKpiItem } from '../data/roleKpis';

// ── helpers ────────────────────────────────────────────────────────────────────

function getRatingBand(score: number): { label: string; color: string; bg: string } {
  if (score >= 9) return { label: 'Excellent',  color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-300' };
  if (score >= 7) return { label: 'Very Good',  color: 'text-blue-700',    bg: 'bg-blue-50 border-blue-300' };
  if (score >= 5) return { label: 'Good',       color: 'text-amber-700',   bg: 'bg-amber-50 border-amber-300' };
  if (score >= 3) return { label: 'Fair',       color: 'text-orange-700',  bg: 'bg-orange-50 border-orange-300' };
  if (score >= 1) return { label: 'Poor',       color: 'text-rose-700',    bg: 'bg-rose-50 border-rose-300' };
  return               { label: 'Not rated',   color: 'text-slate-500',   bg: 'bg-slate-100 border-slate-200' };
}

function calcAverage(ratings: Record<string, number>): number {
  const vals = Object.values(ratings).filter((v) => typeof v === 'number' && v >= 1);
  if (!vals.length) return 0;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
}

/**
 * Section B (general questions): scored out of 50%.
 * Each item is 1–10, max total = items × 10.
 * We scale that to 50.
 */
function calcSectionBScore(ratings: Record<string, number>, itemIds: string[]): number {
  const vals = itemIds.map((id) => ratings[id] || 0).filter((v) => v >= 1);
  if (!vals.length) return 0;
  const raw = vals.reduce((a, b) => a + b, 0);
  const maxRaw = itemIds.length * 10;
  return Number(((raw / maxRaw) * 50).toFixed(1));
}

/**
 * Role KPI section (supervisor-specific questions): scored out of 100%.
 * Each item is 1–10, max total = items × 10. Scale to 100.
 */
function calcKpiScore(ratings: Record<string, number>, kpiIds: string[]): number {
  const vals = kpiIds.map((id) => ratings[id] || 0).filter((v) => v >= 1);
  if (!vals.length) return 0;
  const raw = vals.reduce((a, b) => a + b, 0);
  const maxRaw = kpiIds.length * 10;
  return Number(((raw / maxRaw) * 100).toFixed(1));
}

// ── props ──────────────────────────────────────────────────────────────────────

interface AppraisalFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  reviewer: Person;
  reviewee: Person;
  groupId: string;
  isSelfAppraisal?: boolean;
  annexRuleTitle?: string;
  annexSlotName?: string;
  initialSubmission?: AppraisalSubmission;
  onSaveDraft: (submission: AppraisalSubmission) => void;
  onSubmitFinal: (submission: AppraisalSubmission) => void;
}

// ── Rating slider row ─────────────────────────────────────────────────────────

interface RatingRowProps {
  item: PerformanceRatingItem;
  value: number;
  comment: string;
  disabled: boolean;
  onChange: (val: number) => void;
  onCommentChange: (val: string) => void;
  index: number;
  isSupervisorSection?: boolean;
}

const RatingRow: React.FC<RatingRowProps> = ({
  item,
  value,
  comment,
  disabled,
  onChange,
  onCommentChange,
  index,
  isSupervisorSection,
}) => {
  const band = getRatingBand(value);

  return (
    <div className={`border rounded-xl p-4 bg-white transition-colors ${value > 0 ? 'border-slate-300' : 'border-slate-200'}`}>
      {/* Title row */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0">
              {isSupervisorSection ? `S${index + 1}.` : `${index + 1}.`}
            </span>
            <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
            {value > 0 && (
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${band.bg} ${band.color}`}>
                {band.label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.description}</p>
        </div>
        {/* Score badge */}
        {value > 0 && (
          <div className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center font-black text-lg border ${band.bg} ${band.color}`}>
            {value}
          </div>
        )}
      </div>

      {/* 1-10 slider */}
      <div className="space-y-2">
        <div className="flex items-center gap-1 flex-wrap">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => {
            const isSelected = value === score;
            let btnClass = 'w-8 h-8 rounded-lg font-bold text-xs transition-all flex items-center justify-center ';
            if (isSelected) {
              if (score >= 9) btnClass += 'bg-emerald-600 text-white ring-2 ring-emerald-600 ring-offset-1 shadow-sm';
              else if (score >= 7) btnClass += 'bg-blue-600 text-white ring-2 ring-blue-600 ring-offset-1 shadow-sm';
              else if (score >= 5) btnClass += 'bg-amber-500 text-white ring-2 ring-amber-500 ring-offset-1 shadow-sm';
              else if (score >= 3) btnClass += 'bg-orange-500 text-white ring-2 ring-orange-500 ring-offset-1 shadow-sm';
              else btnClass += 'bg-rose-500 text-white ring-2 ring-rose-500 ring-offset-1 shadow-sm';
            } else if (disabled) {
              btnClass += 'bg-slate-100 text-slate-400 cursor-not-allowed';
            } else {
              btnClass += 'bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 cursor-pointer';
            }
            return (
              <button
                key={score}
                type="button"
                disabled={disabled}
                onClick={() => onChange(score)}
                className={btnClass}
              >
                {score}
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] text-slate-400 font-medium px-0.5">
          <span>1 = {item.lowLabel}</span>
          <span>10 = {item.highLabel}</span>
        </div>
      </div>

      {/* Comment box */}
      <div className="mt-3">
        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
          Comment{item.commentRequired ? <span className="text-rose-500 ml-0.5">*</span> : ' (optional)'}
        </label>
        <textarea
          rows={2}
          disabled={disabled}
          value={comment}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="e.g. Usually on time, sometimes late for early morning shifts…"
          className="w-full text-xs text-slate-900 bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-slate-50 disabled:text-slate-500 transition-colors resize-none"
        />
      </div>
    </div>
  );
};

// ── KPI rating row (role-specific, same visual as RatingRow) ─────────────────

interface KpiRatingRowProps {
  kpi: RoleKpiItem;
  value: number;
  comment: string;
  disabled: boolean;
  onChange: (val: number) => void;
  onCommentChange: (val: string) => void;
  index: number;
}

const KpiRatingRow: React.FC<KpiRatingRowProps> = ({
  kpi, value, comment, disabled, onChange, onCommentChange, index,
}) => {
  const band = getRatingBand(value);
  return (
    <div className={`border rounded-xl p-4 bg-white transition-colors ${value > 0 ? 'border-indigo-200' : 'border-slate-200'}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0">KPI {index + 1}.</span>
            <h4 className="text-sm font-bold text-slate-900">{kpi.title}</h4>
            {value > 0 && (
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${band.bg} ${band.color}`}>
                {band.label}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{kpi.description}</p>
        </div>
        {value > 0 && (
          <div className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center font-black text-lg border ${band.bg} ${band.color}`}>
            {value}
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-1 flex-wrap">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => {
            const isSelected = value === score;
            let btnClass = 'w-8 h-8 rounded-lg font-bold text-xs transition-all flex items-center justify-center ';
            if (isSelected) {
              if (score >= 9) btnClass += 'bg-emerald-600 text-white ring-2 ring-emerald-600 ring-offset-1 shadow-sm';
              else if (score >= 7) btnClass += 'bg-blue-600 text-white ring-2 ring-blue-600 ring-offset-1 shadow-sm';
              else if (score >= 5) btnClass += 'bg-amber-500 text-white ring-2 ring-amber-500 ring-offset-1 shadow-sm';
              else if (score >= 3) btnClass += 'bg-orange-500 text-white ring-2 ring-orange-500 ring-offset-1 shadow-sm';
              else btnClass += 'bg-rose-500 text-white ring-2 ring-rose-500 ring-offset-1 shadow-sm';
            } else if (disabled) {
              btnClass += 'bg-slate-100 text-slate-400 cursor-not-allowed';
            } else {
              btnClass += 'bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 text-slate-700 active:scale-95 cursor-pointer';
            }
            return (
              <button key={score} type="button" disabled={disabled} onClick={() => onChange(score)} className={btnClass}>
                {score}
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] text-slate-400 font-medium px-0.5">
          <span>1 = {kpi.lowLabel}</span>
          <span>10 = {kpi.highLabel}</span>
        </div>
      </div>
      <div className="mt-3">
        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Comment (optional)</label>
        <textarea
          rows={2}
          disabled={disabled}
          value={comment}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="Add a specific observation…"
          className="w-full text-xs text-slate-900 bg-white border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50 disabled:text-slate-500 transition-colors resize-none"
        />
      </div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────

export const AppraisalFormModal: React.FC<AppraisalFormModalProps> = ({
  isOpen,
  onClose,
  reviewer,
  reviewee: initialReviewee,
  groupId,
  isSelfAppraisal = false,
  annexRuleTitle,
  annexSlotName,
  initialSubmission,
  onSaveDraft,
  onSubmitFinal,
}) => {
  // ── Section A ──
  const [relationship, setRelationship] = useState<RelationshipType | ''>('');

  // ── Section B ──
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [ratingComments, setRatingComments] = useState<Record<string, string>>({});

  // ── Section C ──
  const [keyAchievements, setKeyAchievements] = useState('');

  // ── Section D ──
  const [finalComment, setFinalComment] = useState('');

  // ── UI state ──
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Live question lists
  const [perfItems, setPerfItems] = useState<PerformanceRatingItem[]>(() => loadPerformanceRatings());
  const [supItems, setSupItems] = useState<PerformanceRatingItem[]>(() => loadSupervisorRatings());

  const reviewee = initialReviewee;

  // Is this evaluating the HR Department entity (not an individual)?
  const isHRDept = reviewee.id === 'DEPT-HR';

  const revieweeIsSupervisor = useMemo(() => isPersonSupervisor(reviewee), [reviewee]);

  // Role-specific KPI group (Section A Core KPIs)
  const roleKpiGroup = useMemo(() => getKpisForRole(reviewee.role), [reviewee.role]);

  // Section B uses only the standard performance items (no supervisor extras)
  const activeItems = perfItems;

  // ── Init / reset on open ──────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    // Reload questions in case admin edited them
    setPerfItems(loadPerformanceRatings());
    setSupItems(loadSupervisorRatings());

    if (initialSubmission) {
      setRelationship((initialSubmission.relationship as RelationshipType | '') || '');
      setRatings(initialSubmission.ratings || {});
      setRatingComments(initialSubmission.ratingComments || {});
      setKeyAchievements(initialSubmission.keyAchievements || '');
      setFinalComment(initialSubmission.finalComment || '');
    } else {
      setRelationship('');
      setRatings({});
      setRatingComments({});
      setKeyAchievements('');
      setFinalComment('');
    }

    setShowConfirmSubmit(false);
    setSaveStatus(null);
  }, [isOpen, initialSubmission]);

  if (!isOpen) return null;

  const isSubmitted = initialSubmission?.status === 'submitted';

  // Scores
  const sectionBScore = calcSectionBScore(ratings, perfItems.map((i) => i.id));
  const kpiScore = roleKpiGroup ? calcKpiScore(ratings, roleKpiGroup.kpis.map((k) => k.id)) : null;
  const avgScore = calcAverage(ratings); // kept for confirm dialog

  // Validation
  const allRated = activeItems.every(
    (item) => typeof ratings[item.id] === 'number' && ratings[item.id] >= 1
  );
  const allKpisRated = !roleKpiGroup || roleKpiGroup.kpis.every(
    (k) => typeof ratings[k.id] === 'number' && ratings[k.id] >= 1
  );
  const canSubmit =
    relationship !== '' &&
    allRated &&
    allKpisRated &&
    keyAchievements.trim().length >= 10;

  // ── handlers ─────────────────────────────────────────────────────────────
  const handleRating = (id: string, val: number) => {
    if (isSubmitted) return;
    setRatings((p) => ({ ...p, [id]: val }));
  };

  const handleComment = (id: string, val: string) => {
    if (isSubmitted) return;
    setRatingComments((p) => ({ ...p, [id]: val }));
  };

  const buildSubmission = (status: 'draft' | 'submitted'): AppraisalSubmission => ({
    id: `${reviewer.id}__${reviewee.id}`,
    reviewerId: reviewer.id,
    revieweeId: reviewee.id,
    groupId,
    isSelfAppraisal,
    relationship: relationship as RelationshipType,
    ratings,
    ratingComments,
    keyAchievements,
    finalComment,
    // Legacy compat
    feedback: {
      strengths: keyAchievements,
      improvements: finalComment,
      specificObservation: '',
    },
    status,
    updatedAt: new Date().toISOString(),
    submittedAt: status === 'submitted' ? new Date().toISOString() : undefined,
    annexRuleTitle,
    annexSlotName,
  });

  const handleSaveDraft = () => {
    onSaveDraft(buildSubmission('draft'));
    setSaveStatus('Draft saved');
    setTimeout(() => setSaveStatus(null), 2500);
  };

  const handleConfirmSubmit = () => {
    onSubmitFinal(buildSubmission('submitted'));
    setShowConfirmSubmit(false);
    onClose();
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[94vh] flex flex-col overflow-hidden">

        {/* ── Header ── */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded-full">
                {isHRDept ? 'Department Evaluation' : 'Peer Appraisal'}
              </span>
              {annexRuleTitle && (
                <span className="text-[11px] font-medium text-slate-700 bg-white border border-slate-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-indigo-500" />
                  {annexRuleTitle}
                </span>
              )}
              {isSubmitted && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Submitted
                </span>
              )}
            </div>
            <h2 className="text-base font-black text-slate-900">
              {isHRDept ? 'HR Department Evaluation Form' : 'Staff Performance Appraisal Form'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Reviewer: <strong className="text-slate-700">{reviewer.name}</strong>
              {' · '}{reviewer.department}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto">

          {/* Submitted banner */}
          {isSubmitted && (
            <div className="mx-5 mt-5 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>This appraisal has been finalised and submitted to HR.</strong>
                <p className="mt-0.5 text-emerald-700">
                  Submitted{' '}
                  {initialSubmission?.submittedAt
                    ? new Date(initialSubmission.submittedAt).toLocaleString()
                    : 'in an earlier session'}
                  . Read-only audit view.
                </p>
              </div>
            </div>
          )}

          <div className="p-5 space-y-8">

            {/* ════ SECTION A: DEMOGRAPHICS ════ */}
            <section>
              <SectionHeader icon={<Users className="w-4 h-4 text-indigo-500" />} label="SECTION A" title="Demographics" />

              <div className="space-y-4 mt-4">
                {/* Employee / Department being reviewed */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isHRDept ? 'Department Being Evaluated' : 'Employee Being Reviewed'}
                  </label>
                  <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                    {isHRDept ? (
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">HR</div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                        {reviewee.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900">{reviewee.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {isHRDept ? 'Department — Human Resources · Kampala' : `${reviewee.role} · ${reviewee.department}`}
                      </p>
                    </div>
                  </div>
                  {isHRDept && (
                    <p className="mt-1.5 text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                      <Info className="w-3 h-3 shrink-0" />
                      You are evaluating the HR Department as a whole — not an individual. Please rate based on your direct experience with the department.
                    </p>
                  )}
                </div>

                {/* Relationship */}
                <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Your Relationship to the {isHRDept ? 'HR Department' : 'Employee'} <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {(isHRDept
                        ? ['Manager / Supervisor', 'Peer / Colleague', 'Direct Report'] as RelationshipType[]
                        : ['Manager / Supervisor', 'Peer / Colleague', 'Direct Report'] as RelationshipType[]
                      ).map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isSubmitted}
                          onClick={() => setRelationship(r)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold border transition-all ${
                            relationship === r
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : isSubmitted
                              ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400 hover:text-indigo-700'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    {!relationship && !isSubmitted && (
                      <p className="text-[11px] text-amber-600 mt-1.5">Please select your relationship to continue.</p>
                    )}
                  </div>
              </div>
            </section>

            {/* ════ SECTION A2: ROLE-SPECIFIC CORE KPIs ════ */}
            {roleKpiGroup && (
              <section>
                <SectionHeader
                  icon={<Star className="w-4 h-4 text-indigo-500" />}
                  label="SECTION A — CORE KPIs"
                  title={`${roleKpiGroup.roleLabel} — Key Performance Indicators`}
                  subtitle={`These questions are specific to the ${roleKpiGroup.roleLabel} role and measure core job performance against defined KPIs.`}
                />
                <div className="mt-4 space-y-4">
                  {roleKpiGroup.kpis.map((kpi, idx) => (
                    <KpiRatingRow
                      key={kpi.id}
                      kpi={kpi}
                      value={ratings[kpi.id] || 0}
                      comment={ratingComments[kpi.id] || ''}
                      disabled={isSubmitted}
                      onChange={(v) => handleRating(kpi.id, v)}
                      onCommentChange={(v) => handleComment(kpi.id, v)}
                      index={idx}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* ════ 1-10 SCALE LEGEND ════ */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Info className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">Rating Scale Guide (1 – 10)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { range: '1 – 2', label: 'Poor', desc: 'Consistently fails to meet expectations. Immediate intervention needed.', color: 'text-rose-700 bg-rose-50 border-rose-200' },
                  { range: '3 – 4', label: 'Fair', desc: 'Frequently falls short or needs constant reminders.', color: 'text-orange-700 bg-orange-50 border-orange-200' },
                  { range: '5 – 6', label: 'Good', desc: 'Meets standard expectations consistently and reliably.', color: 'text-amber-700 bg-amber-50 border-amber-200' },
                  { range: '7 – 8', label: 'Very Good', desc: 'Exceeds standard expectations regularly; highly reliable.', color: 'text-blue-700 bg-blue-50 border-blue-200' },
                  { range: '9 – 10', label: 'Excellent', desc: 'Sets a benchmark for others; exemplary performance.', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                ].map((b) => (
                  <div key={b.range} className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 ${b.color}`}>
                    <span className="font-black shrink-0 w-9">{b.range}</span>
                    <span><strong>{b.label}:</strong> {b.desc}</span>
                  </div>
                ))}
              </div>

              {/* Live score strips */}
              <div className="mt-3 space-y-2">
                {/* Section B score */}
                <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  <span className="text-[11px] font-bold text-amber-800">Section B — General Performance</span>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-black text-amber-700">{sectionBScore > 0 ? sectionBScore : '—'}</span>
                    <span className="text-[11px] text-amber-600 font-semibold">/ 50%</span>
                    <span className="text-[11px] text-amber-600">
                      ({Object.values(ratings).filter((_, i) => perfItems.map(p => p.id).includes(Object.keys(ratings)[i]) && Object.values(ratings)[i] >= 1).length}/{perfItems.length} rated)
                    </span>
                  </div>
                </div>
                {/* KPI score */}
                {roleKpiGroup && (
                  <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                    <span className="text-[11px] font-bold text-indigo-800">Section A KPIs — {roleKpiGroup.roleLabel}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-black text-indigo-700">{kpiScore !== null && kpiScore > 0 ? kpiScore : '—'}</span>
                      <span className="text-[11px] text-indigo-600 font-semibold">/ 100%</span>
                      <span className="text-[11px] text-indigo-600">
                        ({roleKpiGroup.kpis.filter(k => (ratings[k.id] || 0) >= 1).length}/{roleKpiGroup.kpis.length} rated)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ════ SECTION B: PERFORMANCE RATINGS ════ */}
            <section>
              <SectionHeader
                icon={<Star className="w-4 h-4 text-amber-500" />}
                label="SECTION B"
                title={isHRDept ? 'Behaviour & Conduct Ratings' : 'Performance Ratings'}
                subtitle={isHRDept ? 'Rate the HR department staff on the following behavioural indicators based on your direct interactions.' : undefined}
              />

              <div className="mt-4 space-y-4">
                {perfItems.map((item, idx) => (
                  <RatingRow
                    key={item.id}
                    item={item}
                    value={ratings[item.id] || 0}
                    comment={ratingComments[item.id] || ''}
                    disabled={isSubmitted}
                    onChange={(v) => handleRating(item.id, v)}
                    onCommentChange={(v) => handleComment(item.id, v)}
                    index={idx}
                  />
                ))}
              </div>
            </section>

            {/* ════ SECTION C: KEY ACHIEVEMENTS ════ */}
            <section>
              <SectionHeader icon={<Trophy className="w-4 h-4 text-amber-500" />} label="SECTION C" title="Key Achievements" />
              <div className="mt-4">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isHRDept
                    ? 'What are the KEY ACHIEVEMENTS of the HR Department in this period?'
                    : 'What are the KEY ACHIEVEMENTS made by this staff in this period?'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="mb-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5 text-[11px] text-blue-800 space-y-1">
                  {isHRDept ? (
                    <>
                      <p className="font-semibold">Please list 2–3 specific HR department achievements. Examples:</p>
                      <ul className="space-y-0.5 ml-2">
                        <li>• Filled vacancies quickly and onboarded new staff well</li>
                        <li>• Resolved staff concerns promptly and fairly</li>
                        <li>• Organised training or staff engagement activities that improved skills or morale</li>
                      </ul>
                      <p className="text-blue-700">If no major achievement: write "No major achievement noted" or "Maintained good performance"</p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">Please list 2–3 specific achievements. Examples:</p>
                      <ul className="space-y-0.5 ml-2">
                        <li>• Reduced errors at verification desk from 10% to 2%</li>
                        <li>• Trained 5 new staff</li>
                        <li>• Led queue management during peak month of August</li>
                        <li>• Received positive client feedback / No complaints</li>
                      </ul>
                      <p className="text-blue-700">If no major achievement: write "No major achievement noted" or "Maintained good performance"</p>
                    </>
                  )}
                </div>
                <textarea
                  rows={4}
                  disabled={isSubmitted}
                  value={keyAchievements}
                  onChange={(e) => setKeyAchievements(e.target.value)}
                  placeholder="List key achievements here…"
                  className="w-full text-xs text-slate-900 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-slate-50 disabled:text-slate-500 transition-colors"
                />
                {keyAchievements.trim().length > 0 && keyAchievements.trim().length < 10 && (
                  <p className="text-[11px] text-amber-600 mt-1">Please provide at least 10 characters.</p>
                )}
              </div>
            </section>

            {/* ════ SECTION D: FINAL COMMENT ════ */}
            <section>
              <SectionHeader icon={<MessageSquare className="w-4 h-4 text-slate-500" />} label="SECTION D" title="Final Comments" />
              <div className="mt-4">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Any other comment or recommendation for improvement / reward?{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  disabled={isSubmitted}
                  value={finalComment}
                  onChange={(e) => setFinalComment(e.target.value)}
                  placeholder="e.g. Recommend for promotion consideration / Needs coaching on time management…"
                  className="w-full text-xs text-slate-900 bg-white border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-slate-50 disabled:text-slate-500 transition-colors"
                />
              </div>
            </section>

          </div>{/* /p-5 */}
        </div>{/* /scrollable */}

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {saveStatus && (
              <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />{saveStatus}
              </span>
            )}
            {!isSubmitted && !saveStatus && (
              <span className="text-[11px] text-slate-400">Drafts save to your device.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors">
              Close
            </button>

            {!isSubmitted && (
              <>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-3.5 h-3.5 text-slate-500" />Save Draft
                </button>

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => setShowConfirmSubmit(true)}
                  title={!canSubmit ? 'Complete all required fields to submit.' : 'Submit final appraisal'}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm ${
                    canSubmit
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />Submit Final
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── Confirm overlay ── */}
        {showConfirmSubmit && (
          <div className="fixed inset-0 z-60 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200">
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-3">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black text-slate-900">Confirm Final Submission</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                You are submitting your evaluation for{' '}
                <strong className="text-slate-900">{reviewee.name}</strong>.
                {sectionBScore > 0 && (
                  <span> Section B: <strong className="text-amber-700">{sectionBScore}/50%</strong></span>
                )}
                {kpiScore !== null && kpiScore > 0 && (
                  <span> · KPIs: <strong className="text-indigo-700">{kpiScore}/100%</strong></span>
                )}
              </p>
              <div className="mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                Once submitted, this record is sealed and forwarded to HR. It cannot be changed afterwards.
              </div>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowConfirmSubmit(false)} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">
                  Go Back
                </button>
                <button type="button" onClick={handleConfirmSubmit} className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm">
                  Yes, Submit
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

// ── Helper: section header ─────────────────────────────────────────────────────
const SectionHeader: React.FC<{
  icon: React.ReactNode;
  label: string;
  title: string;
  subtitle?: string;
}> = ({ icon, label, title, subtitle }) => (
  <div className="border-b border-slate-200 pb-3">
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</span>
      <ChevronRight className="w-3 h-3 text-slate-300" />
      <h3 className="text-sm font-black text-slate-900">{title}</h3>
    </div>
    {subtitle && <p className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 mt-2">{subtitle}</p>}
  </div>
);
