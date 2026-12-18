import React, { useEffect, useId, useRef, useState } from 'react';
import { Box, CheckCircle2, Factory, Pause, Play, Truck, Wrench } from 'lucide-react';

export type PipelineStage = 'pack' | 'load' | 'transit' | 'deliver';

export const PIPELINE_STAGES: {
  id: PipelineStage;
  step: string;
  label: string;
  shortLabel: string;
  caption: string;
  startSec: number;
  endSec: number;
}[] = [
  {
    id: 'pack',
    step: '01',
    label: 'Packing Spare Part',
    shortLabel: 'Pack',
    caption: 'Precision part is placed in a protective parcel and sealed with a tamper-evident strip.',
    startSec: 0,
    endSec: 2.3,
  },
  {
    id: 'load',
    step: '02',
    label: 'Loading into Truck',
    shortLabel: 'Load',
    caption: 'Sealed parcel glides into the route-matched truck as pickup OTP locks the bay.',
    startSec: 2.3,
    endSec: 4.1,
  },
  {
    id: 'transit',
    step: '03',
    label: 'Corridor Transit',
    shortLabel: 'Transit',
    caption: 'Live GPS telemetry tracks the truck effortlessly along the industrial corridor.',
    startSec: 4.1,
    endSec: 7.4,
  },
  {
    id: 'deliver',
    step: '04',
    label: 'Delivered at Factory',
    shortLabel: 'Delivered',
    caption: 'Parcel arrives at the factory receiving bay with 6-digit OTP confirmation.',
    startSec: 7.4,
    endSec: 9.8,
  },
];

export function statusToPipelineStage(status?: string): PipelineStage {
  switch (status) {
    case 'confirmed':
    case 'preparing':
    case 'matching':
    case 'offered':
      return 'pack';
    case 'ready_for_pickup':
    case 'assigned':
    case 'en_route_to_pickup':
      return 'load';
    case 'picked_up':
    case 'in_transit':
      return 'transit';
    case 'delivered':
    case 'completed':
      return 'deliver';
    default:
      return 'pack';
  }
}

/* Smooth easing helpers */
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const range01 = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const TOTAL_LOOP_SEC = 9.8;

interface DeliveryPipelineAnimationProps {
  /** Provide a live order/delivery status to lock the animation to that real phase. */
  status?: string;
  /** Auto-cycle seamlessly through all 4 stages (for LandingPage). */
  autoPlay?: boolean;
  /** Visual theme: dark for hero glassmorphic stage, light for tracking/dashboards. */
  theme?: 'dark' | 'light';
  /** Optional part name displayed in the stage header. */
  partName?: string;
  /** Optional ETA label shown in header. */
  etaLabel?: string;
  /** Compact horizontal progress strip for dashboard order cards. */
  compact?: boolean;
}

export const DeliveryPipelineAnimation: React.FC<DeliveryPipelineAnimationProps> = ({
  status,
  autoPlay = false,
  theme = 'light',
  partName,
  etaLabel,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const lockedStage = status ? statusToPipelineStage(status) : null;

  const [uiStage, setUiStage] = useState<PipelineStage>(lockedStage || 'pack');
  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay || Boolean(lockedStage));

  // Refs for 60fps direct DOM mutation (zero React re-renders per frame)
  const stageGroupRef = useRef<SVGGElement | null>(null);
  const partRef = useRef<SVGGElement | null>(null);
  const boxGroupRef = useRef<SVGGElement | null>(null);
  const flapLeftRef = useRef<SVGPolygonElement | null>(null);
  const flapRightRef = useRef<SVGPolygonElement | null>(null);
  const tapeRef = useRef<SVGRectElement | null>(null);
  const boxInsideTruckRef = useRef<SVGGElement | null>(null);
  const truckGroupRef = useRef<SVGGElement | null>(null);
  const rearDoorRef = useRef<SVGRectElement | null>(null);
  const lockPulseRef = useRef<SVGCircleElement | null>(null);
  const wheelBackRef = useRef<SVGGElement | null>(null);
  const wheelFrontRef = useRef<SVGGElement | null>(null);
  const roadMarksRef = useRef<SVGGElement | null>(null);
  const parallaxRef = useRef<SVGGElement | null>(null);
  const gpsRingRef = useRef<SVGCircleElement | null>(null);
  const speedLinesRef = useRef<SVGGElement | null>(null);
  const headlightRef = useRef<SVGPolygonElement | null>(null);
  const otpBadgeRef = useRef<SVGGElement | null>(null);
  const otpRippleRef = useRef<SVGCircleElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const timeRef = useRef<number>(lockedStage ? PIPELINE_STAGES.find((s) => s.id === lockedStage)!.startSec : 0);
  const lastStageRef = useRef<PipelineStage>(uiStage);
  const transitWheelRef = useRef<number>(0);
  const transitRoadRef = useRef<number>(0);
  const transitParallaxRef = useRef<number>(0);

  useEffect(() => {
    if (lockedStage) {
      setUiStage(lockedStage);
      lastStageRef.current = lockedStage;
      const meta = PIPELINE_STAGES.find((s) => s.id === lockedStage)!;
      timeRef.current = meta.startSec;
      setIsPlaying(true);
    }
  }, [lockedStage]);

  useEffect(() => {
    if (compact) return;
    let rafId = 0;
    let lastTs = performance.now();

    const applyFrame = (t: number, dt: number, isContinuousTransit: boolean) => {
      // Determine active stage for UI pill sync
      let currentStage: PipelineStage = 'pack';
      if (lockedStage) {
        currentStage = lockedStage;
      } else if (t >= 7.4) {
        currentStage = 'deliver';
      } else if (t >= 4.1) {
        currentStage = 'transit';
      } else if (t >= 2.3) {
        currentStage = 'load';
      } else {
        currentStage = 'pack';
      }

      if (currentStage !== lastStageRef.current) {
        lastStageRef.current = currentStage;
        setUiStage(currentStage);
      }

      // Cross-fade opacity at very start/end of full loop
      let stageOpacity = 1;
      if (!lockedStage) {
        if (t < 0.25) stageOpacity = easeOutCubic(t / 0.25);
        else if (t > TOTAL_LOOP_SEC - 0.3) stageOpacity = clamp01((TOTAL_LOOP_SEC - t) / 0.3);
      } else if (lockedStage === 'pack') {
        if (t < 0.2) stageOpacity = easeOutCubic(t / 0.2);
        else if (t > 2.1) stageOpacity = clamp01((2.3 - t) / 0.2);
      } else if (lockedStage === 'load') {
        if (t < 2.45) stageOpacity = easeOutCubic((t - 2.3) / 0.15);
        else if (t > 3.95) stageOpacity = clamp01((4.1 - t) / 0.15);
      }
      if (stageGroupRef.current) {
        stageGroupRef.current.style.opacity = String(stageOpacity);
      }

      // 1. SPARE PART DROP (0.15s -> 1.15s)
      const partDrop = easeInOutCubic(range01(t, 0.25, 1.1));
      const partHover = Math.sin(t * 4) * 2.5 * (1 - partDrop);
      const partY = lerp(52, 128, partDrop) + partHover;
      const partRot = lerp(-18, 42, partDrop);
      const partScale = lerp(1, 0.72, easeInOutCubic(range01(t, 0.75, 1.15)));
      const partAlpha =
        t < 0.25
          ? easeOutCubic(t / 0.25)
          : t > 0.95
            ? 1 - easeOutCubic(range01(t, 0.95, 1.15))
            : 1;

      if (partRef.current) {
        partRef.current.setAttribute(
          'transform',
          `translate(86, ${partY.toFixed(2)}) rotate(${partRot.toFixed(2)}) scale(${partScale.toFixed(3)})`
        );
        partRef.current.style.opacity = String(partAlpha);
      }

      // 2. BOX FLAPS & TAPE SEAL (1.05s -> 2.15s)
      const flapClose = easeInOutCubic(range01(t, 1.05, 1.6));
      const flapAngle = lerp(-44, 0, flapClose);
      const tapeScale = easeOutCubic(range01(t, 1.55, 2.08));

      if (flapLeftRef.current) {
        flapLeftRef.current.setAttribute('transform', `rotate(${flapAngle.toFixed(2)})`);
      }
      if (flapRightRef.current) {
        flapRightRef.current.setAttribute('transform', `rotate(${(-flapAngle).toFixed(2)})`);
      }
      if (tapeRef.current) {
        tapeRef.current.setAttribute('transform', `scale(${tapeScale.toFixed(3)}, 1)`);
        tapeRef.current.style.opacity = String(tapeScale > 0.02 ? 1 : 0);
      }

      // 3. BOX POSITION: Supplier Pad -> Truck -> Factory Pad
      // Base box origin is (58, 114), width 56, height 40
      let boxX = 58;
      let boxY = 114;
      let boxScale = 1;
      let boxAlpha = 1;

      if (t >= 2.25 && t < 4.1) {
        // Loading into truck (2.3s -> 3.4s)
        const loadP = easeInOutCubic(range01(t, 2.3, 3.35));
        const arcLift = Math.sin(loadP * Math.PI) * -14;
        boxX = lerp(58, 190, loadP);
        boxY = lerp(114, 108, loadP) + arcLift;
        boxScale = lerp(1, 0.78, loadP);
        boxAlpha = t > 3.2 ? 1 - easeOutCubic(range01(t, 3.2, 3.45)) : 1;
      } else if (t >= 4.1 && t < 7.6) {
        boxAlpha = 0; // Safely inside truck
      } else if (t >= 7.6) {
        // Unloading onto factory pad (7.65s -> 8.45s)
        const unloadP = easeOutCubic(range01(t, 7.65, 8.45));
        const arcLift = Math.sin(unloadP * Math.PI) * -10;
        boxX = lerp(292, 404, unloadP);
        boxY = lerp(108, 114, unloadP) + arcLift;
        boxScale = lerp(0.78, 1, unloadP);
        boxAlpha = range01(t, 7.62, 7.82);
      }

      if (boxGroupRef.current) {
        boxGroupRef.current.setAttribute(
          'transform',
          `translate(${boxX.toFixed(2)}, ${boxY.toFixed(2)}) scale(${boxScale.toFixed(3)})`
        );
        boxGroupRef.current.style.opacity = String(boxAlpha);
      }

      // Box visible inside cargo bay while rear door is open during loading/unloading
      if (boxInsideTruckRef.current) {
        const showInside = (t >= 3.2 && t <= 3.9) || (t >= 7.45 && t <= 7.85);
        boxInsideTruckRef.current.style.opacity = showInside ? '1' : '0';
      }

      // 4. TRUCK MOTION, DOOR, WHEELS & PHYSICS
      // Base truck parked for loading at x = 188, drives to x = 296 during transit (4.1 -> 7.4)
      let truckX = 188;
      let truckY = 78;
      let truckTilt = 0;
      let doorOpen = 1; // 1 = open, 0 = closed
      let speedFactor = 0;

      if (isContinuousTransit) {
        truckX = 212 + Math.sin(performance.now() * 0.0014) * 14;
        truckY = 78 + Math.sin(performance.now() * 0.012) * 1.1;
        truckTilt = Math.cos(performance.now() * 0.0014) * -0.4;
        doorOpen = 0;
        speedFactor = 1;
      } else {
        // Rear door closes after box enters (3.45 -> 3.95)
        if (t < 3.45) {
          doorOpen = 1;
        } else if (t < 3.95) {
          doorOpen = 1 - easeInOutCubic(range01(t, 3.45, 3.95));
        } else if (t < 7.4) {
          doorOpen = 0;
        } else if (t < 7.75) {
          doorOpen = easeOutCubic(range01(t, 7.4, 7.75));
        } else {
          doorOpen = 1;
        }

        // Truck driving phase (4.15 -> 7.35)
        if (t >= 4.15 && t <= 7.35) {
          const driveP = easeInOutCubic(range01(t, 4.15, 7.35));
          truckX = lerp(188, 286, driveP);
          // Velocity curve derivative: peaks in middle
          speedFactor = Math.sin(range01(t, 4.15, 7.35) * Math.PI);
          // Subtle suspension micro-bounce proportional to speed
          truckY = 78 + Math.sin(t * 20) * 1.15 * speedFactor;
          // Subtle acceleration pitch up, braking dip down
          const accelDip =
            t < 5.0
              ? -1.2 * Math.sin(range01(t, 4.15, 5.0) * Math.PI)
              : t > 6.5
                ? 1.1 * Math.sin(range01(t, 6.5, 7.35) * Math.PI)
                : 0;
          truckTilt = accelDip;
        } else if (t > 7.35) {
          truckX = 286;
          // Gentle arrival settle
          const settleP = range01(t, 7.35, 7.65);
          truckTilt = Math.sin(settleP * Math.PI) * 0.6 * (1 - settleP);
        }
      }

      if (truckGroupRef.current) {
        truckGroupRef.current.setAttribute(
          'transform',
          `translate(${truckX.toFixed(2)}, ${truckY.toFixed(2)}) rotate(${truckTilt.toFixed(2)}, 75, 65)`
        );
      }

      if (rearDoorRef.current) {
        const doorScaleY = lerp(0.12, 1, 1 - doorOpen);
        rearDoorRef.current.setAttribute('transform', `scale(1, ${doorScaleY.toFixed(3)})`);
      }

      // Lock pulse when door finishes closing
      if (lockPulseRef.current) {
        const lockP = range01(t, 3.85, 4.25);
        const showLock = !isContinuousTransit && lockP > 0 && lockP < 1;
        lockPulseRef.current.style.opacity = showLock ? String((1 - lockP) * 0.85) : '0';
        lockPulseRef.current.setAttribute('r', String(lerp(4, 18, easeOutCubic(lockP)).toFixed(2)));
      }

      // Physics-coupled wheels, road & parallax
      if (isContinuousTransit) {
        transitWheelRef.current = (transitWheelRef.current + dt * 420) % 360;
        transitRoadRef.current = (transitRoadRef.current + dt * 165) % 44;
        transitParallaxRef.current = (transitParallaxRef.current + dt * 28) % 140;
      } else if (t >= 4.15 && t <= 7.35) {
        transitWheelRef.current = (transitWheelRef.current + dt * 460 * speedFactor) % 360;
        transitRoadRef.current = (transitRoadRef.current + dt * 190 * speedFactor) % 44;
        transitParallaxRef.current = (transitParallaxRef.current + dt * 32 * speedFactor) % 140;
      } else {
        transitRoadRef.current = 0;
      }

      if (wheelBackRef.current) {
        wheelBackRef.current.setAttribute('transform', `rotate(${transitWheelRef.current.toFixed(1)})`);
      }
      if (wheelFrontRef.current) {
        wheelFrontRef.current.setAttribute('transform', `rotate(${transitWheelRef.current.toFixed(1)})`);
      }
      if (roadMarksRef.current) {
        roadMarksRef.current.setAttribute(
          'transform',
          `translate(${(-transitRoadRef.current).toFixed(2)}, 0)`
        );
      }
      if (parallaxRef.current) {
        parallaxRef.current.setAttribute(
          'transform',
          `translate(${(-transitParallaxRef.current).toFixed(2)}, 0)`
        );
      }

      // Speed streaks & headlight glow during transit
      if (speedLinesRef.current) {
        speedLinesRef.current.style.opacity = String(clamp01(speedFactor * 1.15).toFixed(2));
      }
      if (headlightRef.current) {
        headlightRef.current.style.opacity = String((0.12 + speedFactor * 0.25).toFixed(2));
      }

      // GPS live pulse on truck cab during transit
      if (gpsRingRef.current) {
        const gpsActive = isContinuousTransit || (t >= 4.2 && t <= 7.4);
        if (gpsActive) {
          const ringP = ((isContinuousTransit ? performance.now() * 0.001 : t) * 0.85) % 1;
          gpsRingRef.current.setAttribute('r', String(lerp(4, 20, easeOutCubic(ringP)).toFixed(2)));
          gpsRingRef.current.style.opacity = String(((1 - ringP) * 0.75).toFixed(2));
        } else {
          gpsRingRef.current.style.opacity = '0';
        }
      }

      // 5. OTP VERIFIED BADGE & RIPPLE (8.35s -> 9.6s)
      const badgeIn = easeOutBack(range01(t, 8.35, 8.85));
      const badgeAlpha = t >= 8.35 ? clamp01(range01(t, 8.35, 8.55)) : 0;
      if (otpBadgeRef.current) {
        otpBadgeRef.current.setAttribute(
          'transform',
          `translate(454, 102) scale(${badgeIn.toFixed(3)})`
        );
        otpBadgeRef.current.style.opacity = String(badgeAlpha);
      }
      if (otpRippleRef.current) {
        if (t >= 8.45) {
          const ripP = ((t - 8.45) * 0.9) % 1;
          otpRippleRef.current.setAttribute('r', String(lerp(13, 30, easeOutCubic(ripP)).toFixed(2)));
          otpRippleRef.current.style.opacity = String(((1 - ripP) * 0.55).toFixed(2));
        } else {
          otpRippleRef.current.style.opacity = '0';
        }
      }

      // 6. Smooth 60fps progress bar
      if (progressBarRef.current) {
        const pct = lockedStage
          ? ((PIPELINE_STAGES.findIndex((s) => s.id === lockedStage) + 1) / PIPELINE_STAGES.length) * 100
          : (t / TOTAL_LOOP_SEC) * 100;
        progressBarRef.current.style.width = `${clamp01(pct / 100) * 100}%`;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlaying) {
        if (!lockedStage) {
          timeRef.current = (timeRef.current + dt) % TOTAL_LOOP_SEC;
        } else if (lockedStage === 'pack') {
          timeRef.current += dt;
          if (timeRef.current >= 2.3) timeRef.current = 0;
        } else if (lockedStage === 'load') {
          timeRef.current += dt;
          if (timeRef.current >= 4.1) timeRef.current = 2.3;
        } else if (lockedStage === 'transit') {
          timeRef.current = 5.75;
        } else if (lockedStage === 'deliver') {
          timeRef.current += dt;
          if (timeRef.current > 9.45) timeRef.current = 8.45;
          if (timeRef.current < 7.55) timeRef.current = 7.55;
        }
      }

      applyFrame(timeRef.current, dt, lockedStage === 'transit');
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [compact, isPlaying, lockedStage]);

  const activeIdx = PIPELINE_STAGES.findIndex((s) => s.id === uiStage);
  const currentMeta = PIPELINE_STAGES[activeIdx] || PIPELINE_STAGES[0];
  const isDark = theme === 'dark';

  const handleSelectStage = (stage: PipelineStage) => {
    if (lockedStage) return;
    const meta = PIPELINE_STAGES.find((s) => s.id === stage);
    if (!meta) return;
    timeRef.current = meta.startSec + 0.08;
    lastStageRef.current = stage;
    setUiStage(stage);
  };

  if (compact) {
    return (
      <div className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          {PIPELINE_STAGES.map((stage, idx) => {
            const done = idx < activeIdx;
            const current = idx === activeIdx;
            const Icon =
              stage.id === 'pack'
                ? Wrench
                : stage.id === 'load'
                  ? Box
                  : stage.id === 'transit'
                    ? Truck
                    : Factory;
            return (
              <React.Fragment key={stage.id}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                      current
                        ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/25 ring-4 ring-blue-100'
                        : done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-400'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Icon className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold truncate hidden sm:inline ${
                      current ? 'text-blue-700' : done ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {stage.shortLabel}
                  </span>
                </div>
                {idx < PIPELINE_STAGES.length - 1 && (
                  <div className="flex-1 h-1 rounded-full bg-slate-200 overflow-hidden mx-1">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        done
                          ? 'w-full bg-emerald-500'
                          : current
                            ? 'w-2/3 bg-blue-600 animate-pulse'
                            : 'w-0'
                      }`}
                    />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-all ${
        isDark
          ? 'bg-[#09101E]/95 border-white/15 text-white shadow-[0_24px_60px_-15px_rgba(2,6,23,0.75)] backdrop-blur-xl'
          : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.08)]'
      }`}
    >
      {/* Top Bar */}
      <div
        className={`px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 border-b ${
          isDark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/60'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span
              className={`text-[10px] font-bold uppercase tracking-widest truncate ${
                isDark ? 'text-blue-300' : 'text-blue-700'
              }`}
            >
              {lockedStage ? 'Live Order Telemetry' : 'End-to-End Dispatch Flow'}
            </span>
          </div>
          <div className="text-xs sm:text-sm font-semibold tracking-tight truncate mt-0.5">
            {partName ? (
              <>
                <span>{partName}</span>
                <span className={isDark ? 'text-slate-400 font-normal' : 'text-slate-500 font-normal'}>
                  {' '}
                  · {currentMeta.label}
                </span>
              </>
            ) : (
              currentMeta.label
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {etaLabel && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums ${
                isDark
                  ? 'bg-blue-500/15 text-blue-300 border border-blue-400/25'
                  : 'bg-blue-50 text-blue-700 border border-blue-200/80'
              }`}
            >
              {etaLabel}
            </span>
          )}
          {!lockedStage && (
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 hover:bg-white/20 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
              title={isPlaying ? 'Pause preview' : 'Play preview'}
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Unified Seamless 60fps SVG Stage */}
      <div
        className={`relative px-2 sm:px-3 pt-2 sm:pt-3 pb-1 ${
          isDark
            ? 'bg-[radial-gradient(ellipse_at_50%_40%,rgba(37,99,235,0.16),rgba(9,16,30,0)_72%)]'
            : 'bg-[radial-gradient(ellipse_at_50%_40%,rgba(219,234,254,0.55),rgba(248,250,252,0.4)_72%)]'
        }`}
      >
        <svg
          viewBox="0 0 520 192"
          className="w-full aspect-[520/192] h-auto max-h-56 select-none overflow-hidden"
          role="img"
          aria-label={currentMeta.label}
        >
          <defs>
            {/* Subtle architectural dot pattern */}
            <pattern id={`${uid}-dots`} width="18" height="18" patternUnits="userSpaceOnUse">
              <circle
                cx="2"
                cy="2"
                r="0.9"
                fill={isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.18)'}
              />
            </pattern>

            {/* Steel Bearing Gradient */}
            <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="50%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>

            {/* Warm Kraft Parcel Gradient */}
            <linearGradient id={`${uid}-kraft`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E8C9A0" />
              <stop offset="100%" stopColor="#CE9F68" />
            </linearGradient>
            <linearGradient id={`${uid}-kraftFlap`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F2DAC0" />
              <stop offset="100%" stopColor="#DDB684" />
            </linearGradient>

            {/* Modern Truck Cargo & Cab Gradients */}
            <linearGradient id={`${uid}-cargo`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
            <linearGradient id={`${uid}-cab`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#93C5FD" />
            </linearGradient>
            <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${uid}-stageClip`}>
              <rect x="0" y="0" width="520" height="192" />
            </clipPath>
          </defs>

          {/* Subtle dot grid */}
          <rect x="0" y="0" width="520" height="160" fill={`url(#${uid}-dots)`} />

          {/* Soft Parallax Corridor Silhouette */}
          <g clipPath={`url(#${uid}-stageClip)`}>
            <g ref={parallaxRef}>
              {[40, 180, 320, 460, 600].map((px, i) => (
                <g key={i} opacity={isDark ? 0.14 : 0.22}>
                  <rect
                    x={px}
                    y="122"
                    width="18"
                    height="36"
                    rx="2"
                    fill={isDark ? '#64748B' : '#94A3B8'}
                  />
                  <rect
                    x={px + 24}
                    y="132"
                    width="28"
                    height="26"
                    rx="2"
                    fill={isDark ? '#475569' : '#CBD5E1'}
                  />
                </g>
              ))}
            </g>
          </g>

          {/* Highway / Corridor Road Surface */}
          <rect
            x="16"
            y="156"
            width="488"
            height="14"
            rx="7"
            fill={isDark ? '#141E33' : '#E2E8F0'}
          />
          <g clipPath={`url(#${uid}-stageClip)`}>
            <g ref={roadMarksRef}>
              {Array.from({ length: 14 }).map((_, i) => (
                <rect
                  key={i}
                  x={22 + i * 44}
                  y="162"
                  width="20"
                  height="2"
                  rx="1"
                  fill={isDark ? 'rgba(96,165,250,0.4)' : 'rgba(100,116,139,0.45)'}
                />
              ))}
            </g>
          </g>

          {/* Left Landmark: Supplier Bay */}
          <g opacity={isDark ? 0.7 : 0.9}>
            <rect
              x="36"
              y="154"
              width="98"
              height="4"
              rx="2"
              fill={isDark ? '#1E293B' : '#CBD5E1'}
            />
            <text
              x="85"
              y="184"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.2"
              fill={isDark ? '#64748B' : '#64748B'}
            >
              SUPPLIER BAY
            </text>
          </g>

          {/* Right Landmark: Factory Plant */}
          <g transform="translate(394, 62)">
            <rect
              x="16"
              y="8"
              width="9"
              height="24"
              rx="2"
              fill={isDark ? '#1E293B' : '#CBD5E1'}
            />
            <rect
              x="31"
              y="14"
              width="9"
              height="18"
              rx="2"
              fill={isDark ? '#334155' : '#94A3B8'}
            />
            <path
              d="M0,38 L28,22 L28,38 L56,22 L56,38 L84,22 L84,38 L104,38 L104,94 L0,94 Z"
              fill={isDark ? '#131D31' : '#F1F5F9'}
              stroke={isDark ? '#293548' : '#CBD5E1'}
              strokeWidth="1.2"
            />
            {/* Receiving bay opening */}
            <rect
              x="10"
              y="56"
              width="46"
              height="38"
              rx="3"
              fill={isDark ? '#080E1B' : '#E2E8F0'}
            />
            {/* Lit windows */}
            <rect x="66" y="52" width="12" height="10" rx="2" fill="#3B82F6" opacity="0.55" />
            <rect x="83" y="52" width="12" height="10" rx="2" fill="#3B82F6" opacity="0.55" />
            <text
              x="52"
              y="122"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="1.2"
              fill={isDark ? '#64748B' : '#64748B'}
            >
              FACTORY GATE
            </text>
          </g>

          {/* Animated Foreground Choreography Group */}
          <g ref={stageGroupRef}>
            {/* === PRECISION SPARE PART (Machined Bearing/Gear) === */}
            <g ref={partRef} transform="translate(86, 52)">
              <circle r="15" fill={`url(#${uid}-steel)`} />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <rect
                  key={deg}
                  x="-2.2"
                  y="-18.5"
                  width="4.4"
                  height="5"
                  rx="1"
                  fill="#94A3B8"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle
                r="9.5"
                fill={isDark ? '#0B1221' : '#F8FAFC'}
                stroke="#CBD5E1"
                strokeWidth="1.5"
              />
              <circle r="4" fill="#3B82F6" />
            </g>

            {/* === MODERN INDUSTRIAL DELIVERY TRUCK === */}
            <g ref={truckGroupRef} transform="translate(188, 78)">
              {/* Ground shadow */}
              <ellipse
                cx="76"
                cy="79"
                rx="74"
                ry="4"
                fill={isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)'}
              />

              {/* Speed lines behind truck */}
              <g ref={speedLinesRef} opacity="0">
                <line
                  x1="-8"
                  y1="26"
                  x2="-36"
                  y2="26"
                  stroke="#60A5FA"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <line
                  x1="-4"
                  y1="40"
                  x2="-46"
                  y2="40"
                  stroke="#93C5FD"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              </g>

              {/* Live GPS Beacon on Cab Roof */}
              <circle
                ref={gpsRingRef}
                cx="128"
                cy="18"
                r="6"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.8"
                opacity="0"
              />
              <circle cx="128" cy="18" r="2.8" fill="#10B981" />

              {/* Cargo Container */}
              <rect
                x="0"
                y="12"
                width="104"
                height="58"
                rx="6"
                fill={`url(#${uid}-cargo)`}
              />
              {/* Subtle top highlight */}
              <line
                x1="6"
                y1="13"
                x2="98"
                y2="13"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
              />

              {/* Open cargo bay cutout on rear left */}
              <rect x="2" y="18" width="22" height="48" rx="3" fill="#091122" />

              {/* Parcel resting inside cargo bay */}
              <g ref={boxInsideTruckRef} transform="translate(4, 34)" opacity="0">
                <rect width="18" height="28" rx="2" fill={`url(#${uid}-kraft)`} />
                <rect width="18" height="4" rx="1" fill="#3B82F6" />
              </g>

              {/* Animated Roll-down Rear Shutter */}
              <g transform="translate(2, 18)">
                <rect
                  ref={rearDoorRef}
                  x="0"
                  y="0"
                  width="22"
                  height="48"
                  rx="2.5"
                  fill="#BFDBFE"
                  opacity="0.92"
                />
              </g>
              {/* Lock pulse ring */}
              <circle
                ref={lockPulseRef}
                cx="13"
                cy="62"
                r="4"
                fill="none"
                stroke="#60A5FA"
                strokeWidth="2"
                opacity="0"
              />

              {/* Truck Branding */}
              <text
                x="64"
                y="38"
                textAnchor="middle"
                fontSize="8.2"
                fontWeight="800"
                letterSpacing="1"
                fill="#FFFFFF"
              >
                UDYOGMITRA
              </text>
              <rect x="44" y="44" width="40" height="2.2" rx="1.1" fill="#93C5FD" opacity="0.65" />

              {/* Aerodynamic Cab */}
              <path
                d="M106,22 L134,22 C142,22 148,28 150,36 L154,54 L154,70 L106,70 Z"
                fill={`url(#${uid}-cab)`}
              />
              {/* Windshield */}
              <path d="M114,28 L133,28 L142,45 L114,45 Z" fill={`url(#${uid}-glass)`} />
              {/* Headlight & Soft Beam */}
              <rect x="150" y="55" width="4" height="6" rx="1.5" fill="#FEF08A" />
              <polygon
                ref={headlightRef}
                points="154,54 196,44 196,70 154,62"
                fill={`url(#${uid}-beam)`}
                opacity="0.15"
              />

              {/* Chassis */}
              <rect x="-2" y="68" width="157" height="5" rx="2.5" fill="#0F172A" />

              {/* Alloy Wheels */}
              <g transform="translate(26, 76)">
                <g ref={wheelBackRef}>
                  <circle r="10" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2.5" />
                  <circle r="3.5" fill="#64748B" />
                  <line x1="-6" y1="0" x2="6" y2="0" stroke="#94A3B8" strokeWidth="1.4" />
                  <line x1="0" y1="-6" x2="0" y2="6" stroke="#94A3B8" strokeWidth="1.4" />
                </g>
              </g>
              <g transform="translate(128, 76)">
                <g ref={wheelFrontRef}>
                  <circle r="10" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2.5" />
                  <circle r="3.5" fill="#64748B" />
                  <line x1="-6" y1="0" x2="6" y2="0" stroke="#94A3B8" strokeWidth="1.4" />
                  <line x1="0" y1="-6" x2="0" y2="6" stroke="#94A3B8" strokeWidth="1.4" />
                </g>
              </g>
            </g>

            {/* === SEALABLE INDUSTRIAL PARCEL BOX === */}
            <g ref={boxGroupRef} transform="translate(58, 114)">
              {/* Soft ground shadow */}
              <ellipse
                cx="28"
                cy="42"
                rx="26"
                ry="3"
                fill={isDark ? 'rgba(0,0,0,0.4)' : 'rgba(15,23,42,0.1)'}
              />
              {/* Dark interior rim */}
              <rect x="2" y="1" width="52" height="12" rx="2" fill="#78350F" />

              {/* Left & Right Folding Flaps */}
              <g transform="translate(0, 2)">
                <polygon
                  ref={flapLeftRef}
                  points="0,0 28,0 24,-9 -4,-9"
                  fill={`url(#${uid}-kraftFlap)`}
                />
              </g>
              <g transform="translate(56, 2)">
                <polygon
                  ref={flapRightRef}
                  points="0,0 -28,0 -24,-9 4,-9"
                  fill={`url(#${uid}-kraftFlap)`}
                />
              </g>

              {/* Main Box Body */}
              <rect x="0" y="2" width="56" height="38" rx="4" fill={`url(#${uid}-kraft)`} />
              {/* Subtle top fold seam */}
              <line
                x1="0"
                y1="2.5"
                x2="56"
                y2="2.5"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1"
              />
              {/* Shipping Label */}
              <rect x="10" y="13" width="24" height="13" rx="2" fill="#FFFBEB" opacity="0.92" />
              <line
                x1="14"
                y1="17.5"
                x2="30"
                y2="17.5"
                stroke="#92400E"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <line
                x1="14"
                y1="21.5"
                x2="24"
                y2="21.5"
                stroke="#B45309"
                strokeWidth="1.3"
                strokeLinecap="round"
              />

              {/* Tamper-Evident Blue Tape Seal */}
              <g transform="translate(0, 0)">
                <rect
                  ref={tapeRef}
                  x="0"
                  y="-1"
                  width="56"
                  height="5.5"
                  rx="2"
                  fill="#2563EB"
                  transform="scale(0, 1)"
                />
              </g>
            </g>

            {/* === DELIVERY OTP VERIFIED BADGE === */}
            <circle
              ref={otpRippleRef}
              cx="454"
              cy="102"
              r="14"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              opacity="0"
            />
            <g ref={otpBadgeRef} transform="translate(454, 102) scale(0)" opacity="0">
              <circle r="13" fill="#10B981" />
              <circle r="13" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <path
                d="M-4.5,0.5 L-1.2,3.8 L5,-3.2"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </svg>

        {/* Continuous 60fps progress line */}
        <div
          className={`h-[2px] w-full rounded-full overflow-hidden mt-1 ${
            isDark ? 'bg-white/10' : 'bg-slate-200/70'
          }`}
        >
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 transition-none"
            style={{ width: '0%' }}
          />
        </div>
      </div>

      {/* Clean Minimalist Stage Selector */}
      <div
        className={`px-4 sm:px-5 py-3 sm:py-3.5 ${
          isDark ? 'bg-white/[0.015]' : 'bg-white'
        }`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2.5">
          {PIPELINE_STAGES.map((stage, idx) => {
            const isActive = stage.id === uiStage;
            const isCompleted = idx < activeIdx;
            const interactive = !lockedStage;
            return (
              <button
                key={stage.id}
                type="button"
                disabled={!interactive}
                onClick={() => handleSelectStage(stage.id)}
                className={`px-2.5 py-2 rounded-xl text-left border transition-all duration-200 ${
                  interactive ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isActive
                    ? isDark
                      ? 'bg-blue-600/25 border-blue-400/50 text-white'
                      : 'bg-blue-50/90 border-blue-600/70 text-blue-800'
                    : isCompleted
                      ? isDark
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                        : 'bg-emerald-50/60 border-emerald-200 text-emerald-700'
                      : isDark
                        ? 'bg-white/[0.03] border-white/10 text-slate-400 hover:bg-white/[0.07]'
                        : 'bg-slate-50/80 border-slate-200/80 text-slate-500 hover:border-slate-300'
                }`}
              >
                <div className="text-[10px] font-mono font-bold opacity-75">{stage.step}</div>
                <div className="text-xs font-semibold truncate">{stage.shortLabel}</div>
              </button>
            );
          })}
        </div>

        <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {currentMeta.caption}
        </p>
      </div>
    </div>
  );
};
