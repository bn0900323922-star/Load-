import React, { useEffect, useRef } from 'react';
import { CompanionOutfit, LoadAction, LoadEmotion } from '../types';

export type ChibiPoseMode = 'stand' | 'lie_paws' | 'in_box';
export type ChibiStrideMode = 'idle' | 'walk' | 'run_in' | 'run_out' | 'peeking';

export interface ChibiLoadSpriteProps {
  outfit: CompanionOutfit;
  emotion: LoadEmotion;
  action?: LoadAction;
  poseMode?: ChibiPoseMode;
  strideMode?: ChibiStrideMode;
  facing?: 1 | -1;
  isDragging?: boolean;
  isCrying?: boolean;
  isBlinking?: boolean;
  isSpeaking?: boolean;
  isTypingByUser?: boolean;
  isSleeping?: boolean;
  isReading?: boolean;
  gazeX?: number;
  gazeY?: number;
  className?: string;
}

/**
 * Cardboard Box Back & Front for "趴在箱子里" pose
 */
const CardboardBoxBack: React.FC = () => (
  <svg
    viewBox="0 0 96 124"
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 w-full h-full z-0"
  >
    <rect x="14" y="76" width="68" height="36" rx="3" fill="#6E4E33" stroke="#3F2B1B" strokeWidth="2" />
    <rect x="17" y="79" width="62" height="30" fill="#8A6444" />
  </svg>
);

const CardboardBoxFront: React.FC = () => (
  <svg
    viewBox="0 0 96 124"
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 w-full h-full z-20 drop-shadow-[0_3px_6px_rgba(0,0,0,0.18)]"
  >
    {/* Left & Right Flaps */}
    <path d="M 12 86 L 36 86 L 33 95 L 9 95 Z" fill="#E3BC8D" stroke="#4B3624" strokeWidth="2" strokeLinejoin="round" />
    <path d="M 60 86 L 84 86 L 87 95 L 63 95 Z" fill="#E3BC8D" stroke="#4B3624" strokeWidth="2" strokeLinejoin="round" />
    {/* Box Front Face */}
    <rect x="14" y="88" width="68" height="31" rx="2.5" fill="#CCA06E" stroke="#4B3624" strokeWidth="2" />
    <rect x="15" y="89" width="66" height="5" fill="#B58756" />
    {/* Tape & Label */}
    <rect x="43" y="88" width="10" height="10" fill="#EFE4D2" />
    <rect x="35" y="100" width="26" height="13" rx="2" fill="#EAD5B8" stroke="#A6825C" strokeWidth="1" />
    <path
      d="M 48 110 C 44 107 42.5 104.5 44.5 103 C 46 102 47.5 103.2 48 104.2 C 48.5 103.2 50 102 51.5 103 C 53.5 104.5 52 107 48 110 Z"
      fill="#8C6542"
    />
  </svg>
);

/**
 * Pixel-Chibi Load Desk Pet Sprite matching the user's attached reference design:
 * - 100% transparent background
 * - Exact fluffy layered ash-grey hair with dark diamond tuft accent on top-left bangs (NO cat ears!)
 * - Half-lidded dull matte deep-violet eyes (no white specular highlights) + autonomous left/right/down glancing
 * - Black high-collar coat with red trim, diagonal red placket & red chest button
 * - Articulated 4 limbs (arms & legs walk, wave, rest as paws, dangle/kick when dragged)
 * - Visible lifted back-of-coat fabric pinched behind the neck/shoulders when dragged ("拖拽时背后的衣服被提起")
 */
export const ChibiLoadSprite: React.FC<ChibiLoadSpriteProps> = ({
  outfit,
  emotion,
  action = 'none',
  poseMode = 'stand',
  strideMode = 'idle',
  facing = 1,
  isDragging = false,
  isCrying = false,
  isSpeaking = false,
  isTypingByUser = false,
  isSleeping = false,
  gazeX = 0,
  className = 'w-full h-full',
}) => {
  const rigRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const leftArmRef = useRef<SVGGElement>(null);
  const rightArmRef = useRef<SVGGElement>(null);
  const leftLegRef = useRef<SVGGElement>(null);
  const rightLegRef = useRef<SVGGElement>(null);
  const torsoRef = useRef<SVGGElement>(null);
  const leftPupilRef = useRef<SVGGElement>(null);
  const rightPupilRef = useRef<SVGGElement>(null);

  const animRef = useRef({
    poseMode,
    strideMode,
    action,
    isDragging,
    isSpeaking,
    isTypingByUser,
    isSleeping,
    emotion,
    gazeX,
    facing,
    prevMs: 0,
    smoothY: 0,
    smoothRot: 0,
    smoothScaleX: 1,
    smoothScaleY: 1,
    lookX: 0,
    lookY: 0,
    targetLookX: 0,
    targetLookY: 0,
    nextLookSwitchAt: 0,
  });

  animRef.current.poseMode = poseMode;
  animRef.current.strideMode = strideMode;
  animRef.current.action = action;
  animRef.current.isDragging = isDragging;
  animRef.current.isSpeaking = isSpeaking;
  animRef.current.isTypingByUser = isTypingByUser;
  animRef.current.isSleeping = isSleeping;
  animRef.current.emotion = emotion;
  animRef.current.gazeX = gazeX;
  animRef.current.facing = facing;

  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    animRef.current.prevMs = t0;
    animRef.current.nextLookSwitchAt = t0 + 900;

    const tick = (now: number) => {
      const s = animRef.current;
      const dt = Math.max(0.004, Math.min(0.045, (now - s.prevMs) / 1000));
      s.prevMs = now;
      const t = (now - t0) / 1000;

      // Autonomous left-right-down eye glancing ("眼球左顾右盼")
      if (now >= s.nextLookSwitchAt) {
        if (s.isDragging) {
          s.targetLookX = Math.random() < 0.5 ? -1.8 : 1.8;
          s.targetLookY = 1.1;
          s.nextLookSwitchAt = now + 520 + Math.random() * 480;
        } else {
          const patterns = [
            { x: -1.9, y: 0 },
            { x: 1.9, y: 0 },
            { x: 0, y: 0 },
            { x: -1.4, y: 0.8 },
            { x: 1.4, y: 0.8 },
            { x: 0, y: 0.9 },
          ];
          const pick = patterns[Math.floor(Math.random() * patterns.length)];
          s.targetLookX = pick.x;
          s.targetLookY = pick.y;
          s.nextLookSwitchAt = now + 1150 + Math.random() * 1850;
        }
      }

      const lookEase = 1 - Math.exp(-12 * dt);
      const desiredLookX = s.gazeX !== 0 ? s.gazeX * 1.7 : s.targetLookX;
      s.lookX += (desiredLookX - s.lookX) * lookEase;
      s.lookY += (s.targetLookY - s.lookY) * lookEase;

      if (leftPupilRef.current) {
        leftPupilRef.current.setAttribute(
          'transform',
          `translate(${s.lookX.toFixed(2)}, ${s.lookY.toFixed(2)})`
        );
      }
      if (rightPupilRef.current) {
        rightPupilRef.current.setAttribute(
          'transform',
          `translate(${s.lookX.toFixed(2)}, ${s.lookY.toFixed(2)})`
        );
      }

      // Whole-body & 4-limb kinematics
      let targetY = Math.sin(t * 2.1) * 1.6;
      let targetRot = Math.sin(t * 1.35) * 1.8;
      let targetScaleX = 1;
      let targetScaleY = 1 + Math.sin(t * 2.1) * 0.01;

      let lArmDeg = Math.sin(t * 2.1) * 5;
      let rArmDeg = -Math.sin(t * 2.1) * 5;
      let lLegDeg = 0;
      let rLegDeg = 0;
      let headDeg = Math.sin(t * 1.3) * 1.8;
      let headShiftY = 0;
      let torsoStretchY = 1;
      let torsoShiftY = 0;

      if (s.isDragging) {
        // Back of clothes pinched up behind neck/shoulders: coat pulled high, head droops forward slightly, limbs dangle & kick
        targetY = -2 + Math.sin(t * 6.8) * 1.4;
        targetRot = Math.sin(t * 6.2) * 8.5;
        targetScaleX = 0.94;
        targetScaleY = 1.07;
        torsoStretchY = 1.1;
        torsoShiftY = 2.0;
        headShiftY = 4.2;
        headDeg = 7 + Math.sin(t * 7.2) * 3.8;
        lArmDeg = 22 + Math.sin(t * 10.5) * 15;
        rArmDeg = -22 - Math.sin(t * 10.5) * 15;
        lLegDeg = Math.sin(t * 11.4) * 26;
        rLegDeg = -Math.sin(t * 11.4) * 26;
      } else if (s.poseMode === 'lie_paws') {
        targetY = 15 + Math.sin(t * 1.5) * 1.0;
        targetRot = 4 + Math.sin(t * 1.1) * 1.4;
        targetScaleX = 1.03;
        targetScaleY = 0.9;
        lArmDeg = -56 + Math.sin(t * 1.5) * 3;
        rArmDeg = 56 - Math.sin(t * 1.5) * 3;
        lLegDeg = 62;
        rLegDeg = -62;
        headDeg = -5 + Math.sin(t * 1.2) * 2;
      } else if (s.poseMode === 'in_box') {
        targetY = 14 + Math.sin(t * 1.8) * 1.2;
        targetRot = Math.sin(t * 1.3) * 1.6;
        lArmDeg = -32;
        rArmDeg = 32;
        lLegDeg = 0;
        rLegDeg = 0;
        headDeg = Math.sin(t * 1.6) * 2.2;
      } else if (s.strideMode === 'peeking') {
        targetY = Math.sin(t * 1.8) * 1.4;
        targetRot = 10 + Math.sin(t * 1.2) * 1.6;
        lArmDeg = -18;
        rArmDeg = 12;
      } else if (s.strideMode === 'walk' || s.strideMode === 'run_in' || s.strideMode === 'run_out') {
        const speed = s.strideMode === 'walk' ? 8.6 : 12.2;
        const amp = s.strideMode === 'walk' ? 25 : 35;
        targetY = -Math.abs(Math.sin(t * speed)) * 4.0;
        targetRot = Math.sin(t * speed) * 2.8;
        lLegDeg = Math.sin(t * speed) * amp;
        rLegDeg = -Math.sin(t * speed) * amp;
        lArmDeg = -Math.sin(t * speed) * (amp * 0.85);
        rArmDeg = Math.sin(t * speed) * (amp * 0.85);
        headDeg = Math.sin(t * speed * 0.5) * 2.2;
      } else if (s.isSpeaking || s.action === 'pat_head') {
        targetY = -Math.abs(Math.sin(t * 8.4)) * 2.0;
        lArmDeg = 12 + Math.sin(t * 7.2) * 12;
        rArmDeg = -32 - Math.sin(t * 8.4) * 14;
        headDeg = Math.sin(t * 4.5) * 3.8;
      } else if (s.isSleeping || s.emotion === 'sleepy') {
        targetY = 3 + Math.sin(t * 1.0) * 1.0;
        headDeg = 7 + Math.sin(t * 1.0) * 2.0;
        lArmDeg = 6;
        rArmDeg = -6;
      } else if (s.emotion === 'angry') {
        lArmDeg = 18 + Math.sin(t * 6) * 4;
        rArmDeg = -18 - Math.sin(t * 6) * 4;
        headDeg = -3;
      }

      const ease = 1 - Math.exp(-12 * dt);
      s.smoothY += (targetY - s.smoothY) * ease;
      s.smoothRot += (targetRot - s.smoothRot) * ease;
      s.smoothScaleX += (targetScaleX - s.smoothScaleX) * ease;
      s.smoothScaleY += (targetScaleY - s.smoothScaleY) * ease;

      if (rigRef.current) {
        const flip = s.facing === -1 ? -1 : 1;
        rigRef.current.style.transformOrigin = s.isDragging ? '50% 34%' : '50% 85%';
        rigRef.current.style.transform = `translate3d(0, ${s.smoothY.toFixed(
          2
        )}px, 0) rotate(${s.smoothRot.toFixed(2)}deg) scale(${(flip * s.smoothScaleX).toFixed(
          3
        )}, ${s.smoothScaleY.toFixed(3)})`;
      }

      if (leftArmRef.current) {
        leftArmRef.current.setAttribute('transform', `rotate(${lArmDeg.toFixed(2)} 34 77)`);
      }
      if (rightArmRef.current) {
        rightArmRef.current.setAttribute('transform', `rotate(${rArmDeg.toFixed(2)} 62 77)`);
      }
      if (leftLegRef.current) {
        leftLegRef.current.setAttribute('transform', `rotate(${lLegDeg.toFixed(2)} 42 98)`);
      }
      if (rightLegRef.current) {
        rightLegRef.current.setAttribute('transform', `rotate(${rLegDeg.toFixed(2)} 54 98)`);
      }
      if (headRef.current) {
        headRef.current.setAttribute(
          'transform',
          `translate(0, ${headShiftY.toFixed(2)}) rotate(${headDeg.toFixed(2)} 48 64)`
        );
      }
      if (torsoRef.current) {
        torsoRef.current.setAttribute(
          'transform',
          `translate(0, ${torsoShiftY.toFixed(2)}) scale(1, ${torsoStretchY.toFixed(3)})`
        );
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const showBlush = emotion === 'blush' || action === 'pat_head' || !isDragging;
  const showStrongBlush = emotion === 'blush' || action === 'pat_head';
  const showAngry = emotion === 'angry';
  const showSad = isCrying || emotion === 'sad';
  const showSmirk = emotion === 'smirk' || emotion === 'peek';
  const showSleep = isSleeping || emotion === 'sleepy';
  const showBox = poseMode === 'in_box' && !isDragging && strideMode === 'idle';
  const showProneShadow = poseMode === 'lie_paws' && !isDragging && strideMode === 'idle';

  // Exact outfit palette anchored to Attachment #1 (charcoal coat + crimson trim)
  const coatMain =
    outfit === 'outing' ? '#49526D' : outfit === 'casual' ? '#38373E' : '#313036';
  const coatTrim =
    outfit === 'outing' ? '#8B97C2' : '#A92431';
  const sleeveColor =
    outfit === 'outing' ? '#515B78' : outfit === 'casual' ? '#38373E' : '#313036';

  return (
    <div
      className={`${className} relative select-none pointer-events-none bg-transparent flex items-center justify-center`}
      aria-label="Load 桌宠"
    >
      {showBox && <CardboardBoxBack />}

      {showProneShadow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[5%] left-[18%] right-[18%] h-2.5 rounded-full bg-black/14 blur-[2px] z-0"
        />
      )}

      <div
        ref={rigRef}
        className="relative w-full h-full bg-transparent flex items-center justify-center will-change-transform z-10"
      >
        <svg
          viewBox="0 0 96 124"
          className="w-full h-full overflow-visible drop-shadow-[0_4px_10px_rgba(15,15,24,0.16)]"
        >
          <defs>
            <linearGradient id="loadChibiIris" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2E1C72" />
              <stop offset="52%" stopColor="#4F30BF" />
              <stop offset="100%" stopColor="#7E61F0" />
            </linearGradient>
          </defs>

          {/* Back-of-Coat Fabric Lifted / Pinched Upward Behind Neck When Dragged ("拖拽时背后的衣服被提起") */}
          {isDragging && (
            <g>
              <path
                d="M 33 76 L 43 44 Q 48 39 53 44 L 63 76 Z"
                fill="#29282D"
                stroke="#18161C"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M 38 68 L 48 45 L 58 68"
                fill="none"
                stroke={coatTrim}
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M 48 44 L 45 58 M 48 44 L 51 58 M 48 44 L 48 64"
                stroke="#5A5863"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <circle cx="48" cy="43" r="3" fill="#1F1D24" opacity="0.24" />
              <path
                d="M 18 48 Q 15 54 18 57 Q 21 54 18 48 Z"
                fill="#60A5FA"
                stroke="#2563EB"
                strokeWidth="0.9"
              />
            </g>
          )}

          {/* Articulated Legs */}
          {!showBox && (
            <>
              <g ref={leftLegRef}>
                <rect x="37" y="96" width="9" height="15" rx="3" fill="#2A292F" stroke="#18161C" strokeWidth="1.9" />
                <rect x="35.5" y="109" width="11" height="6" rx="2.5" fill="#1D1C21" stroke="#141318" strokeWidth="1.8" />
                <line x1="37" y1="112" x2="45" y2="112" stroke={coatTrim} strokeWidth="1.6" />
              </g>
              <g ref={rightLegRef}>
                <rect x="50" y="96" width="9" height="15" rx="3" fill="#2A292F" stroke="#18161C" strokeWidth="1.9" />
                <rect x="49.5" y="109" width="11" height="6" rx="2.5" fill="#1D1C21" stroke="#141318" strokeWidth="1.8" />
                <line x1="51" y1="112" x2="59" y2="112" stroke={coatTrim} strokeWidth="1.6" />
              </g>
            </>
          )}

          {/* Articulated Arms with Crimson Side Seam + Cuff Trim + Pale Hands */}
          <g ref={leftArmRef}>
            <path
              d="M 28.5 74 L 36 74 L 35 94 L 25.5 92.5 Z"
              fill={sleeveColor}
              stroke="#1A181F"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <line x1="29" y1="76" x2="26.2" y2="91.5" stroke={coatTrim} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="26.5" y1="91" x2="34.5" y2="92.5" stroke={coatTrim} strokeWidth="1.5" />
            <circle cx="29.5" cy="95.5" r="3.4" fill="#FDF1EB" stroke="#1A181F" strokeWidth="1.6" />
          </g>
          <g ref={rightArmRef}>
            <path
              d="M 60 74 L 67.5 74 L 70.5 92.5 L 61 94 Z"
              fill={sleeveColor}
              stroke="#1A181F"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <line x1="67" y1="76" x2="69.8" y2="91.5" stroke={coatTrim} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="61.5" y1="92.5" x2="69.5" y2="91" stroke={coatTrim} strokeWidth="1.5" />
            <circle cx="66.5" cy="95.5" r="3.4" fill="#FDF1EB" stroke="#1A181F" strokeWidth="1.6" />
          </g>

          {/* High-Collar Coat Torso matching Attachment #1 */}
          <g ref={torsoRef}>
            <path
              d="M 35 73 L 61 73 L 65.5 99.5 Q 48 102 30.5 99.5 Z"
              fill={coatMain}
              stroke="#1A181F"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d={
                isDragging
                  ? 'M 36 69 L 48 62 L 60 69 L 58 76 L 38 76 Z'
                  : 'M 35.5 69 L 60.5 69 L 59 76.5 L 37 76.5 Z'
              }
              fill={coatMain}
              stroke="#1A181F"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Top Collar Crimson Trim */}
            <path
              d={isDragging ? 'M 36.5 69.5 L 48 63 L 59.5 69.5' : 'M 36.5 69.5 L 59.5 69.5'}
              fill="none"
              stroke={coatTrim}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Diagonal Red Placket + Red Chest Dot + Lower Right Seam Accent */}
            <path
              d="M 36.5 75.5 L 52.5 76.5 L 55 83 L 49.5 99.5"
              fill="none"
              stroke={coatTrim}
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="59" y1="93" x2="59" y2="99.5" stroke={coatTrim} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="44.2" cy="82.5" r="1.9" fill={coatTrim} />
          </g>

          {/* Articulated Head Group (NO Cat Ears — faithful to Attachment #1 pixel chibi!) */}
          <g ref={headRef}>
            {/* Wide Fluffy Silvery-Ash Hair Silhouette */}
            <path
              d="M 18 54 L 15 43 L 19 36 L 17 24 L 27 19 L 33 10 L 46 11 L 55 6 L 69 12 L 78 24 L 81 39 L 77 48 L 80 57 L 72 59 L 71 65 Q 48 71 25 65 L 24 58 L 18 57 Z"
              fill="#ACA0AC"
              stroke="#262028"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />

            {/* Light Lavender Hair Highlight Gleams */}
            <path
              d="M 39 15 Q 47 12 55 16 M 59 13 Q 65 14 68 19 M 23 29 Q 25 27 28 29"
              fill="none"
              stroke="#DFD5DE"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Chibi Face Base */}
            <path
              d="M 27 42 Q 27 67 48 68 Q 69 67 69 42 Q 69 27 48 27 Q 27 27 27 42 Z"
              fill="#FDF4EF"
              stroke="#262028"
              strokeWidth="1.6"
            />

            {/* Matte Lightless Deep-Violet Eyes + Autonomous Glancing Pupils */}
            {showSleep ? (
              <>
                <path d="M 32 49 Q 37 51.8 42 49" fill="none" stroke="#262028" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M 54 49 Q 59 51.8 64 49" fill="none" stroke="#262028" strokeWidth="2.1" strokeLinecap="round" />
              </>
            ) : (
              <>
                {/* Left Eye (Wide, flat-topped matte violet with soft violet bottom crescent, ZERO white dots) */}
                <rect x="29.5" y="44" width="13.5" height="10.4" rx="2.8" fill="#FAF7FC" stroke="#262028" strokeWidth="1.6" />
                <g ref={leftPupilRef}>
                  <rect x="31.3" y="44.8" width="9.8" height="8.8" rx="2.2" fill="url(#loadChibiIris)" />
                  <ellipse cx="36.2" cy="49.0" rx="2.7" ry="2.7" fill="#170C35" />
                </g>
                <path d="M 28.5 44.2 L 43.8 46.2" fill="none" stroke="#1E1822" strokeWidth="2.9" strokeLinecap="round" />

                {/* Right Eye */}
                <rect x="53" y="44" width="13.5" height="10.4" rx="2.8" fill="#FAF7FC" stroke="#262028" strokeWidth="1.6" />
                <g ref={rightPupilRef}>
                  <rect x="54.8" y="44.8" width="9.8" height="8.8" rx="2.2" fill="url(#loadChibiIris)" />
                  <ellipse cx="59.7" cy="49.0" rx="2.7" ry="2.7" fill="#170C35" />
                </g>
                <path d="M 67.5 44.2 L 52.2 46.2" fill="none" stroke="#1E1822" strokeWidth="2.9" strokeLinecap="round" />
              </>
            )}

            {/* Angry / Sad Eyebrows */}
            {showAngry && (
              <>
                <line x1="30" y1="40.5" x2="43" y2="44.5" stroke="#262028" strokeWidth="2.1" strokeLinecap="round" />
                <line x1="66" y1="40.5" x2="53" y2="44.5" stroke="#262028" strokeWidth="2.1" strokeLinecap="round" />
              </>
            )}
            {showSad && (
              <>
                <line x1="30" y1="43.5" x2="42" y2="40.8" stroke="#262028" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="66" y1="43.5" x2="54" y2="40.8" stroke="#262028" strokeWidth="1.8" strokeLinecap="round" />
                <ellipse cx="33.5" cy="56.5" rx="1.6" ry="2.6" fill="#60A5FA" />
                <ellipse cx="62.5" cy="56.5" rx="1.6" ry="2.6" fill="#60A5FA" />
                <circle cx="32.5" cy="61" r="1.4" fill="#93C5FD" />
                <circle cx="63.5" cy="61" r="1.4" fill="#93C5FD" />
              </>
            )}

            {/* Peach Cheek Blush */}
            {showBlush && (
              <>
                <ellipse
                  cx="33"
                  cy="57.2"
                  rx="4"
                  ry="2.1"
                  fill={showStrongBlush ? '#FB7185' : '#F3BDC2'}
                  opacity={showStrongBlush ? 0.72 : 0.78}
                />
                <ellipse
                  cx="63"
                  cy="57.2"
                  rx="4"
                  ry="2.1"
                  fill={showStrongBlush ? '#FB7185' : '#F3BDC2'}
                  opacity={showStrongBlush ? 0.72 : 0.78}
                />
              </>
            )}

            {/* Tiny Chibi Mouth */}
            {isDragging ? (
              <path d="M 45.5 61.5 Q 48 59.5 50.5 61.5" fill="none" stroke="#262028" strokeWidth="1.7" strokeLinecap="round" />
            ) : isSpeaking ? (
              <ellipse cx="48" cy="61.5" rx="2.3" ry="1.9" fill="#E07A85" stroke="#262028" strokeWidth="1.3" />
            ) : showSad ? (
              <path d="M 44.5 62.8 Q 48 59.8 51.5 62.8" fill="none" stroke="#262028" strokeWidth="1.7" strokeLinecap="round" />
            ) : showSmirk ? (
              <path d="M 45 61.2 Q 49 63 52 59.8" fill="none" stroke="#262028" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <circle cx="48" cy="61.5" r="1.25" fill="#262028" />
            )}

            {/* Layered Jagged Bangs */}
            <path
              d="M 21 45 Q 23 19 48 18 Q 73 19 75 45 L 70 54 L 66 41 L 60 51 L 54 38 L 47 51 L 42 37 L 34 49 L 29 39 L 24 53 Z"
              fill="#A598A6"
              stroke="#262028"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Signature Dark Triangle Hair Tuft on Upper-Left Bangs */}
            <path
              d="M 32.5 25 L 36 17.5 L 38.5 26 Z"
              fill="#554B57"
              stroke="#262028"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </g>

          {/* Emotion Badge Cues */}
          {showStrongBlush && (
            <path
              d="M 81 24 C 78 21 76 24 81 28 C 86 24 84 21 81 24 Z"
              fill="#FB7185"
              className="animate-bounce"
            />
          )}
          {showAngry && (
            <path
              d="M 76 23 Q 79 25 79 20 M 84 23 Q 81 25 81 20 M 76 28 Q 79 26 79 31 M 84 28 Q 81 26 81 31"
              fill="none"
              stroke="#E11D48"
              strokeWidth="2"
              strokeLinecap="round"
            />
          )}
          {showSleep && (
            <text x="72" y="22" fontSize="10" fontWeight="800" fill="#6E6796">
              Zzz
            </text>
          )}
        </svg>
      </div>

      {showBox && <CardboardBoxFront />}
    </div>
  );
};
