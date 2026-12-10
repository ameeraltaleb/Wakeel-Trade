'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Eye,
  MessageSquare,
  Newspaper,
  Play,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AGENT_AVATARS } from '@/lib/agent-avatars';
import {
  AIEmployeeData,
  AgentRole,
  MarketSnapshot,
  PublicDecisionSummary,
  PublicEmployeeSummary,
  DecisionLogRecord,
} from '@/lib/types';

export interface OfficeSceneDecisionSummary {
  symbol: string;
  exchange?: string;
  finalAction: string;
  consensusScore: number;
  technicalVerdict: string;
  technicalSummary: string;
  newsVerdict: string;
  newsSummary: string;
  newsSources: string[];
  executorVerdict: string;
  executorSummary: string;
  riskFirewallPassed: boolean;
  riskFirewallReason: string;
}

interface Office3DSceneProps {
  employees: Array<
    Pick<
      AIEmployeeData | PublicEmployeeSummary,
      'role' | 'name' | 'title' | 'active' | 'decisionsCount'
    >
  >;
  activeSnapshot: MarketSnapshot | null;
  openTradesCount: number;
  autoPilotActive: boolean;
  latestDecision:
    | OfficeSceneDecisionSummary
    | PublicDecisionSummary
    | DecisionLogRecord
    | null;
  evaluatingSymbol?: string | null;
  evaluationStage?: string;
  readOnly?: boolean;
  onRunCommittee?: (symbol: string) => void;
  onInspectLatestLog?: () => void;
}

type DialogueBeat = 0 | 1 | 2;
type ChoreographyPhase = 0 | 1 | 2 | 3 | 4;

interface WaypointPose {
  x: number;
  z: number;
  facingAngle: number; // radians around Y (0 faces -Z toward desks)
  mode: 'desk' | 'walk_or_talk';
  zoneLabel: string;
}

interface CharacterRig {
  role: AgentRole;
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  deskPos: { x: number; z: number; facing: number };
  currentX: number;
  currentZ: number;
  currentYaw: number;
  walkPhase: number;
}

function verdictShortAr(verdict?: string): string {
  switch (verdict) {
    case 'BUY':
      return 'شراء';
    case 'SELL':
      return 'بيع';
    case 'BLOCKED':
      return 'حظر بالمخاطر';
    default:
      return 'مراقبة';
  }
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createTileFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F1626';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle tonal noise across tiles
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      if ((gx + gy) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeskWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#242F44';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle =
      y % 8 === 0 ? 'rgba(15, 23, 42, 0.25)' : 'rgba(148, 163, 184, 0.04)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawMonitorScreen(
  canvas: HTMLCanvasElement,
  role: AgentRole,
  symbol: string,
  snapshot: MarketSnapshot | null,
  openTradesCount: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#070B14';
  ctx.fillRect(0, 0, w, h);

  // Grid lines
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.lineWidth = 1;
  for (let y = 24; y < h; y += 28) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
  }

  if (role === 'technical') {
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(symbol, 14, 24);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px monospace';
    ctx.fillText(`RSI ${snapshot?.indicators.rsi14 ?? 54}`, w - 82, 24);

    // Draw candles / sparkline from live snapshot
    const candles = snapshot?.candles.slice(-20) ?? [];
    if (candles.length >= 2) {
      const closes = candles.map((c) => c.close);
      const min = Math.min(...closes);
      const max = Math.max(...closes);
      const span = Math.max(max - min, 0.0001);
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      closes.forEach((v, idx) => {
        const px = 14 + (idx / (closes.length - 1)) * (w - 28);
        const py = h - 22 - ((v - min) / span) * (h - 62);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Miniature candlesticks under the curve
      const barW = Math.max(3, (w - 36) / candles.length - 3);
      candles.forEach((c, idx) => {
        const bx = 14 + (idx / candles.length) * (w - 28);
        const isUp = c.close >= c.open;
        ctx.fillStyle = isUp ? '#10B981' : '#F43F5E';
        const topY = h - 20 - ((Math.max(c.open, c.close) - min) / span) * (h - 66);
        const botY = h - 20 - ((Math.min(c.open, c.close) - min) / span) * (h - 66);
        ctx.fillRect(bx, topY, barW, Math.max(4, botY - topY));
      });
    }
  } else if (role === 'news') {
    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('LIVE NEWS FEED', 14, 24);

    const bars = [
      { y: 42, w: 0.85, c: '#FBBF24' },
      { y: 60, w: 0.68, c: '#38BDF8' },
      { y: 78, w: 0.78, c: '#94A3B8' },
      { y: 96, w: 0.56, c: '#10B981' },
      { y: 114, w: 0.72, c: '#64748B' },
    ];
    bars.forEach((b) => {
      ctx.fillStyle = b.c;
      ctx.fillRect(14, b.y, (w - 28) * b.w, 8);
    });
  } else {
    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(`RISK FIREWALL`, 14, 24);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '14px monospace';
    ctx.fillText(`OPEN: ${openTradesCount}`, w - 82, 24);

    // Bid/Ask depth horizontal bars
    for (let i = 0; i < 5; i++) {
      const y = 42 + i * 17;
      ctx.fillStyle = i < 3 ? '#10B981' : '#F43F5E';
      ctx.fillRect(14, y, ((5 - i) * 0.16 + 0.18) * (w - 28), 9);
    }
  }
}

function createArticulatedEmployee(role: AgentRole): CharacterRig {
  const palette =
    role === 'technical'
      ? {
          jacket: 0x1e3a8a,
          pants: 0x0f172a,
          shirt: 0xbae6fd,
          skin: 0xe2b496,
          hair: 0x1c1917,
          shoe: 0x090d16,
        }
      : role === 'news'
      ? {
          jacket: 0x312e81,
          pants: 0x1e293b,
          shirt: 0xfef3c7,
          skin: 0xeac0a6,
          hair: 0x1e293b, // dark slate hijab
          shoe: 0x0f172a,
        }
      : {
          jacket: 0x064e3b,
          pants: 0x111827,
          shirt: 0xd1fae5,
          skin: 0xd9a888,
          hair: 0x18181b,
          shoe: 0x090d16,
        };

  const suitMat = new THREE.MeshStandardMaterial({
    color: palette.jacket,
    roughness: 0.65,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pants,
    roughness: 0.78,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: palette.shirt,
    roughness: 0.55,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: 0.52,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hair,
    roughness: 0.7,
    metalness: 0.05,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: palette.shoe,
    roughness: 0.32,
    metalness: 0.18,
  });

  const root = new THREE.Group();

  // Pelvis anchor (sits at hip height: ~0.90 standing, ~0.55 seated)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.14, 0.24),
    pantsMat
  );
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Torso group
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);

  const chest = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.48, 0.24),
    suitMat
  );
  chest.position.y = 0.24;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Shirt front collar inset facing -Z
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.22, 0.03),
    shirtMat
  );
  collar.position.set(0, 0.35, -0.115);
  torso.add(collar);

  // Head group pivoted at neck
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0);
  torso.add(head);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10),
    skinMat
  );
  neck.position.y = 0.03;
  head.add(neck);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 14),
    skinMat
  );
  cranium.position.y = 0.17;
  cranium.castShadow = true;
  head.add(cranium);

  if (role === 'news') {
    // Noura: Sculpted multi-part Hijab wrap + shoulder drape
    const hijabCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72),
      hairMat
    );
    hijabCap.position.set(0, 0.18, 0.015);
    hijabCap.rotation.x = 0.22;
    hijabCap.castShadow = true;
    head.add(hijabCap);

    const hijabDrape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.21, 0.22, 12),
      hairMat
    );
    hijabDrape.position.set(0, 0.02, 0.02);
    head.add(hijabDrape);
  } else {
    // Tariq & Faisal: Structured top hair crown + back fade
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairTop.position.set(0, 0.19, 0.012);
    hairTop.rotation.x = 0.24;
    hairTop.castShadow = true;
    head.add(hairTop);
  }

  // Subtle eye dots so facing direction (-Z) is unmistakably clear from corner camera
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
  leftEye.position.set(-0.048, 0.175, -0.132);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
  rightEye.position.set(0.048, 0.175, -0.132);
  head.add(leftEye, rightEye);

  // Arms helper
  function buildArm(side: -1 | 1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.43, 0);
    torso.add(shoulder);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.048, 0.27, 10),
      suitMat
    );
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.04, 0.24, 10),
      suitMat
    );
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
    hand.position.y = -0.25;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs helper (thigh -> knee -> calf -> shoe)
  function buildLeg(side: -1 | 1) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.06, 0.42, 10),
      pantsMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.048, 0.38, 10),
      pantsMat
    );
    calf.position.y = -0.19;
    calf.castShadow = true;
    knee.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), shoeMat);
    shoe.position.set(0, -0.4, -0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const deskX = role === 'technical' ? 5.9 : role === 'news' ? 0 : -5.9;
  const deskZ = -2.25;

  return {
    role,
    root,
    pelvis,
    torso,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    deskPos: { x: deskX, z: deskZ, facing: 0 },
    currentX: deskX,
    currentZ: deskZ,
    currentYaw: 0,
    walkPhase: role === 'technical' ? 0 : role === 'news' ? 1.8 : 3.6,
  };
}

function buildOfficeFurnitureAndArchitecture(scene: THREE.Scene) {
  const floorTex = createTileFloorTexture();
  const deskTex = createDeskWoodTexture();

  // Floor Slab (18m x 11m)
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.2, 11.2), floorMat);
  floor.position.set(0, -0.1, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle Outer Baseboard & Back Architectural Walls (L-shape back + left walls so diagonal corner camera has clear sightline)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x151e30,
    roughness: 0.82,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.55,
  });

  // Back Wall (Z = -5.55)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 3.1, 0.22), wallMat);
  backWall.position.set(0, 1.55, -5.55);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Left Wall (X = -9.05)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.1, 11.2), wallMat);
  leftWall.position.set(-9.05, 1.55, 0);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  // Cutaway Low Architectural Perimeter Curbs on Right & Front so Camera Angle Never Clips
  const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 11.2), trimMat);
  rightCurb.position.set(9.05, 0.14, 0);
  scene.add(rightCurb);
  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.28, 0.2), trimMat);
  frontCurb.position.set(0, 0.14, 5.55);
  scene.add(frontCurb);

  // Glass Partition Walls between Rooms (X = -3.0 and X = +3.0) + Front Room Glass Partitions (Z = +1.05)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.18,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  [-3.0, 3.0].forEach((px) => {
    // Low base rail
    const baseRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 6.5), trimMat);
    baseRail.position.set(px, 0.11, -2.2);
    scene.add(baseRail);
    // Glass pane
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.35), glassMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(px, 1.4, -2.2);
    scene.add(pane);
    // Top aluminum header beam
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 6.5), trimMat);
    topBeam.position.set(px, 2.62, -2.2);
    scene.add(topBeam);
  });

  // Front Partition Line (Z = 1.05) with 3 Clear 1.7m Doorways centered at each room!
  const frontSegments: Array<[number, number]> = [
    [-9.0, -6.75],
    [-5.05, -0.85],
    [0.85, 5.05],
    [6.75, 9.0],
  ];
  frontSegments.forEach(([xStart, xEnd]) => {
    const segW = xEnd - xStart;
    const cx = (xStart + xEnd) / 2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.2, 0.12), trimMat);
    rail.position.set(cx, 0.1, 1.05);
    scene.add(rail);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(segW, 2.2), glassMat);
    glass.position.set(cx, 1.3, 1.05);
    scene.add(glass);

    const top = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.1, 0.12), trimMat);
    top.position.set(cx, 2.45, 1.05);
    scene.add(top);
  });

  // Room Carpets / Area Rugs + Desks + Chairs + Monitors
  const roomConfigs: Array<{
    role: AgentRole;
    centerX: number;
    rugColor: number;
    accentColor: number;
  }> = [
    { role: 'technical', centerX: 5.9, rugColor: 0x10203d, accentColor: 0x38bdf8 },
    { role: 'news', centerX: 0, rugColor: 0x1b1933, accentColor: 0xf59e0b },
    { role: 'executor', centerX: -5.9, rugColor: 0x0e2421, accentColor: 0x10b981 },
  ];

  const deskMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    roughness: 0.45,
    metalness: 0.15,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.72,
  });
  const chairFabric = new THREE.MeshStandardMaterial({
    color: 0x172033,
    roughness: 0.85,
  });

  const monitorTextures: Partial<
    Record<AgentRole, { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }>
  > = {};

  roomConfigs.forEach((cfg) => {
    // Area Rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.025, 4.2),
      new THREE.MeshStandardMaterial({ color: cfg.rugColor, roughness: 0.94 })
    );
    rug.position.set(cfg.centerX, 0.012, -2.5);
    rug.receiveShadow = true;
    scene.add(rug);

    // Executive Desk (Z = -3.15)
    const deskGroup = new THREE.Group();
    deskGroup.position.set(cfg.centerX, 0, -3.15);
    scene.add(deskGroup);

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.05), deskMat);
    top.position.y = 0.76;
    top.castShadow = true;
    top.receiveShadow = true;
    deskGroup.add(top);

    [-1.08, 1.08].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.9), darkMetal);
      leg.position.set(lx, 0.37, 0);
      leg.castShadow = true;
      deskGroup.add(leg);
    });

    // Monitor CanvasTexture
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 256;
    mCanvas.height = 144;
    drawMonitorScreen(mCanvas, cfg.role, 'BTC/USDT', null, 0);
    const mTex = new THREE.CanvasTexture(mCanvas);
    mTex.colorSpace = THREE.SRGBColorSpace;
    monitorTextures[cfg.role] = { canvas: mCanvas, texture: mTex };

    const screenMat = new THREE.MeshStandardMaterial({
      map: mTex,
      emissive: new THREE.Color(cfg.accentColor),
      emissiveMap: mTex,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });

    // Dual / Triple Monitor Stand & Panels facing +Z (toward seated employee)
    const monitorOffsets =
      cfg.role === 'news' ? [-0.68, 0, 0.68] : [-0.46, 0.46];
    monitorOffsets.forEach((mx) => {
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.28, 8),
        darkMetal
      );
      stand.position.set(mx, 0.92, -0.24);
      deskGroup.add(stand);

      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.4, 0.04),
        darkMetal
      );
      bezel.position.set(mx, 1.12, -0.22);
      bezel.rotation.y = mx === 0 ? 0 : mx < 0 ? 0.18 : -0.18;
      bezel.castShadow = true;
      deskGroup.add(bezel);

      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.34), screenMat);
      screen.position.set(mx, 1.12, -0.198);
      screen.rotation.y = bezel.rotation.y;
      deskGroup.add(screen);
    });

    // Keyboard + Coffee Mug on Desk
    const kb = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.025, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    kb.position.set(0, 0.81, 0.22);
    deskGroup.add(kb);

    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    mug.position.set(0.75, 0.85, 0.24);
    mug.castShadow = true;
    deskGroup.add(mug);

    // Ergonomic Swivel Chair (at Z = -2.22, visible when employee stands up!)
    const chair = new THREE.Group();
    chair.position.set(cfg.centerX, 0, -2.22);
    scene.add(chair);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8),
      darkMetal
    );
    stem.position.y = 0.22;
    chair.add(stem);

    const baseCross1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.04, 0.06),
      darkMetal
    );
    baseCross1.position.y = 0.04;
    const baseCross2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.56),
      darkMetal
    );
    baseCross2.position.y = 0.04;
    chair.add(baseCross1, baseCross2);

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.08, 0.52),
      chairFabric
    );
    seat.position.y = 0.46;
    seat.castShadow = true;
    chair.add(seat);

    const backrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.62, 0.08),
      chairFabric
    );
    backrest.position.set(0, 0.8, 0.24);
    backrest.castShadow = true;
    chair.add(backrest);

    // Back-Wall Credenza / Firewall Server Rack
    const credenza = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.82, 0.52),
      cfg.role === 'executor' ? darkMetal : deskMat
    );
    credenza.position.set(cfg.centerX, 0.41, -5.05);
    credenza.castShadow = true;
    credenza.receiveShadow = true;
    scene.add(credenza);

    if (cfg.role === 'executor') {
      // Glowing Firewall LED Strips
      [0.32, 0.52, 0.68].forEach((ly) => {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.03, 0.02),
          new THREE.MeshBasicMaterial({ color: 0x10b981 })
        );
        led.position.set(cfg.centerX, ly, -4.78);
        scene.add(led);
      });
    }

    // Potted Corner Plant
    const plant = new THREE.Group();
    plant.position.set(cfg.centerX + 2.1, 0, -4.85);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 })
    );
    pot.position.y = 0.21;
    pot.castShadow = true;
    plant.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      roughness: 0.65,
    });
    for (let li = 0; li < 6; li++) {
      const ang = (li / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), leafMat);
      leaf.position.set(Math.cos(ang) * 0.15, 0.55 + (li % 2) * 0.08, Math.sin(ang) * 0.15);
      leaf.rotation.z = Math.cos(ang) * 0.45;
      leaf.rotation.x = Math.sin(ang) * 0.45;
      leaf.castShadow = true;
      plant.add(leaf);
    }
    scene.add(plant);
  });

  // Central Corridor Round Glass Briefing Table (X = 0, Z = 3.15)
  const briefingGroup = new THREE.Group();
  briefingGroup.position.set(0, 0, 3.15);
  scene.add(briefingGroup);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.48, 0.72, 16),
    darkMetal
  );
  pedestal.position.y = 0.36;
  pedestal.castShadow = true;
  briefingGroup.add(pedestal);

  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.18, 0.06, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      metalness: 0.2,
    })
  );
  tableTop.position.y = 0.75;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  briefingGroup.add(tableTop);

  // glowing rim on briefing table
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.16, 0.02, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.75;
  briefingGroup.add(rim);

  return { monitorTextures };
}

export default function Office3DScene({
  employees,
  activeSnapshot,
  openTradesCount,
  autoPilotActive,
  latestDecision,
  evaluatingSymbol,
  evaluationStage = '',
  readOnly = false,
  onRunCommittee,
  onInspectLatestLog,
}: Office3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const resetCameraFnRef = useRef<() => void>(() => {});
  const monitorTexturesRef = useRef<
    Partial<Record<AgentRole, { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture }>>
  >({});

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [manualBeat, setManualBeat] = useState<DialogueBeat | null>(null);
  const [briefingGathered, setBriefingGathered] = useState(false);
  const [scenePhase, setScenePhase] = useState<ChoreographyPhase>(0);

  // Refs synced into the Three.js rAF loop so the canvas never rebuilds when props change
  const posesTargetRef = useRef<Record<AgentRole, WaypointPose>>({
    technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التحليل' },
    news: { x: 0, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب الأخبار' },
    executor: { x: -5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التنفيذ' },
  });
  const speakerBubbleElRef = useRef<HTMLDivElement | null>(null);
  const activeSpeakerRef = useRef<AgentRole>('technical');
  const targetSymbol = evaluatingSymbol || activeSnapshot?.symbol || 'BTC/USDT';
  const latestMonitorStateRef = useRef({
    symbol: targetSymbol,
    snapshot: activeSnapshot,
    openTradesCount,
  });

  useEffect(() => {
    latestMonitorStateRef.current = {
      symbol: targetSymbol,
      snapshot: activeSnapshot,
      openTradesCount,
    };
  }, [targetSymbol, activeSnapshot, openTradesCount]);

  const reducedMotion = Boolean(useReducedMotion());

  // Choreography interval
  useEffect(() => {
    if (reducedMotion || evaluatingSymbol || briefingGathered) return;
    const timer = setInterval(() => {
      setScenePhase((prev) => ((prev + 1) % 5) as ChoreographyPhase);
    }, 5200);
    return () => clearInterval(timer);
  }, [reducedMotion, evaluatingSymbol, briefingGathered]);

  const activeStageBeat: DialogueBeat = useMemo(() => {
    if (evaluatingSymbol) {
      if (evaluationStage.includes('نورة') || evaluationStage.includes('الأخبار')) {
        return 1;
      }
      if (evaluationStage.includes('فيصل') || evaluationStage.includes('المخاطر')) {
        return 2;
      }
      return 0;
    }
    if (manualBeat !== null) return manualBeat;
    if (scenePhase === 1) return 0;
    if (scenePhase === 2) return 1;
    if (scenePhase === 3) return 2;
    return 0;
  }, [evaluatingSymbol, evaluationStage, manualBeat, scenePhase]);

  const activeSpeakerRole: AgentRole =
    activeStageBeat === 0 ? 'technical' : activeStageBeat === 1 ? 'news' : 'executor';

  useEffect(() => {
    activeSpeakerRef.current = activeSpeakerRole;
  }, [activeSpeakerRole]);

  // Compute target 3D poses for the three articulated employees
  const computedPoses = useMemo<Record<AgentRole, WaypointPose>>(() => {
    if (briefingGathered || evaluatingSymbol) {
      return {
        technical: {
          x: 1.55,
          z: 3.15,
          facingAngle: Math.PI / 2,
          mode: 'walk_or_talk',
          zoneLabel: 'طاولة الإحاطة',
        },
        news: {
          x: 0,
          z: 1.72,
          facingAngle: Math.PI,
          mode: 'walk_or_talk',
          zoneLabel: 'طاولة الإحاطة',
        },
        executor: {
          x: -1.55,
          z: 3.15,
          facingAngle: -Math.PI / 2,
          mode: 'walk_or_talk',
          zoneLabel: 'طاولة الإحاطة',
        },
      };
    }
    if (manualBeat === 0) {
      return {
        technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'يركّز على الشارت' },
        news: { x: 0, z: -2.22, facingAngle: -0.45, mode: 'desk', zoneLabel: 'يتابع من المكتب' },
        executor: { x: -5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'يراقب المخاطر' },
      };
    }
    if (manualBeat === 1) {
      return {
        technical: { x: 5.9, z: -2.22, facingAngle: 0.45, mode: 'desk', zoneLabel: 'على مكتب التحليل' },
        news: { x: 0, z: 0.6, facingAngle: Math.PI, mode: 'walk_or_talk', zoneLabel: 'عند باب الغرفة' },
        executor: { x: -5.9, z: -2.22, facingAngle: -0.45, mode: 'desk', zoneLabel: 'على مكتب التنفيذ' },
      };
    }
    if (manualBeat === 2) {
      return {
        technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التحليل' },
        news: { x: 0, z: -2.22, facingAngle: 0.45, mode: 'desk', zoneLabel: 'على مكتب الأخبار' },
        executor: { x: -5.9, z: 0.4, facingAngle: Math.PI, mode: 'walk_or_talk', zoneLabel: 'يراجع جدار المخاطر' },
      };
    }
    switch (scenePhase) {
      case 0:
        return {
          technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'يعمل على الشارت' },
          news: { x: 0, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'يمسح الأخبار' },
          executor: { x: -5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'يراقب الصفقات' },
        };
      case 1:
        // Tariq walks out into the corridor toward Noura's glass doorway
        return {
          technical: { x: 1.85, z: 2.05, facingAngle: 0.85, mode: 'walk_or_talk', zoneLabel: 'يمشي لغرفة نورة' },
          news: { x: 0, z: 0.25, facingAngle: Math.PI - 0.35, mode: 'walk_or_talk', zoneLabel: 'عند المدخل الزجاجي' },
          executor: { x: -5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التنفيذ' },
        };
      case 2:
        // Tariq returns to desk; Noura walks across corridor toward Faisal
        return {
          technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التحليل' },
          news: { x: -3.2, z: 2.15, facingAngle: 1.05, mode: 'walk_or_talk', zoneLabel: 'يناقش فيصل بالممر' },
          executor: { x: -5.7, z: 0.65, facingAngle: Math.PI + 0.4, mode: 'walk_or_talk', zoneLabel: 'يستقبل الإحاطة' },
        };
      case 3:
        // All 3 gather around the round glass briefing table in corridor
        return {
          technical: { x: 1.55, z: 3.15, facingAngle: Math.PI / 2, mode: 'walk_or_talk', zoneLabel: 'طاولة الإحاطة' },
          news: { x: 0, z: 1.72, facingAngle: Math.PI, mode: 'walk_or_talk', zoneLabel: 'طاولة الإحاطة' },
          executor: { x: -1.55, z: 3.15, facingAngle: -Math.PI / 2, mode: 'walk_or_talk', zoneLabel: 'طاولة الإحاطة' },
        };
      case 4:
      default:
        // Faisal inspects firewall server rack at back of room while Tariq & Noura type
        return {
          technical: { x: 5.9, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب التحليل' },
          news: { x: 0, z: -2.22, facingAngle: 0, mode: 'desk', zoneLabel: 'على مكتب الأخبار' },
          executor: { x: -4.25, z: -4.15, facingAngle: 0.95, mode: 'walk_or_talk', zoneLabel: 'يفحص خوادم المخاطر' },
        };
    }
  }, [briefingGathered, evaluatingSymbol, manualBeat, scenePhase]);

  const zoneLabels = useMemo<Record<AgentRole, string>>(
    () => ({
      technical: computedPoses.technical.zoneLabel,
      news: computedPoses.news.zoneLabel,
      executor: computedPoses.executor.zoneLabel,
    }),
    [computedPoses]
  );

  useEffect(() => {
    posesTargetRef.current = computedPoses;
  }, [computedPoses]);

  // Update 3D Monitor CanvasTextures whenever market data updates
  useEffect(() => {
    const texMap = monitorTexturesRef.current;
    (['technical', 'news', 'executor'] as AgentRole[]).forEach((role) => {
      const entry = texMap[role];
      if (!entry) return;
      drawMonitorScreen(
        entry.canvas,
        role,
        targetSymbol,
        activeSnapshot,
        openTradesCount
      );
      entry.texture.needsUpdate = true;
    });
  }, [activeSnapshot, targetSymbol, openTradesCount]);

  // Initialize Three.js WebGL Scene ONCE
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => setWebglUnavailable(true));
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.018);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Oblique Diagonal Corner Camera looking across the 3-room office
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
    camera.position.set(11.6, 9.1, 11.4);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, -0.5);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7.5;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.update();
    controlsRef.current = controls;

    resetCameraFnRef.current = () => {
      camera.position.set(11.6, 9.1, 11.4);
      controls.target.set(0, 0.9, -0.5);
      controls.update();
    };

    // Three-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    keyLight.position.set(10, 14, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-10, 7, -8);
    scene.add(rimLight);

    // Subtle localized room overhead point lights
    [5.9, 0, -5.9].forEach((rx) => {
      const pl = new THREE.PointLight(0xe2e8f0, 0.9, 9, 2);
      pl.position.set(rx, 2.7, -2.1);
      scene.add(pl);
    });

    const { monitorTextures } = buildOfficeFurnitureAndArchitecture(scene);
    monitorTexturesRef.current = monitorTextures;
    (['technical', 'news', 'executor'] as AgentRole[]).forEach((role) => {
      const entry = monitorTextures[role];
      if (!entry) return;
      drawMonitorScreen(
        entry.canvas,
        role,
        latestMonitorStateRef.current.symbol,
        latestMonitorStateRef.current.snapshot,
        latestMonitorStateRef.current.openTradesCount
      );
      entry.texture.needsUpdate = true;
    });

    // Build the 3 Articulated Human Employees
    const rigs: Record<AgentRole, CharacterRig> = {
      technical: createArticulatedEmployee('technical'),
      news: createArticulatedEmployee('news'),
      executor: createArticulatedEmployee('executor'),
    };
    (['technical', 'news', 'executor'] as AgentRole[]).forEach((r) => {
      rigs[r].root.position.set(rigs[r].currentX, 0, rigs[r].currentZ);
      scene.add(rigs[r].root);
    });

    // Context Loss Handling
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation Loop with Software-WebGL Pacing Guard
    const clock = new THREE.Clock();
    const headWorld = new THREE.Vector3();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function stepCharacters(dt: number, elapsed: number) {
      const targets = posesTargetRef.current;
      (['technical', 'news', 'executor'] as AgentRole[]).forEach((role) => {
        const rig = rigs[role];
        const target = targets[role];

        // Doorway-aware routing so characters always pass through glass doorways at Z = 1.05 instead of through walls
        let navX = target.x;
        let navZ = target.z;
        const doorZ = 1.45;
        const inOwnRoom = rig.currentZ < 1.05;
        const targetInRoom = target.z < 1.05;
        const targetRoomDoorX =
          target.x > 3 ? 5.9 : target.x < -3 ? -5.9 : 0;
        const currentRoomDoorX =
          rig.currentX > 3 ? 5.9 : rig.currentX < -3 ? -5.9 : 0;

        if (inOwnRoom && !targetInRoom && Math.abs(rig.currentX - currentRoomDoorX) > 0.35) {
          navX = currentRoomDoorX;
          navZ = doorZ;
        } else if (inOwnRoom && !targetInRoom && rig.currentZ < 1.15) {
          navX = currentRoomDoorX;
          navZ = doorZ;
        } else if (!inOwnRoom && targetInRoom && Math.abs(rig.currentX - targetRoomDoorX) > 0.45) {
          navX = targetRoomDoorX;
          navZ = doorZ;
        }

        const dx = navX - rig.currentX;
        const dz = navZ - rig.currentZ;
        const dist = Math.hypot(dx, dz);
        const totalDist = Math.hypot(target.x - rig.currentX, target.z - rig.currentZ);
        const isMoving = totalDist > 0.08 && dist > 0.05;

        if (isMoving) {
          const step = Math.min(dist, 2.35 * dt);
          rig.currentX += (dx / dist) * step;
          rig.currentZ += (dz / dist) * step;
          // Face walking direction (-Z is forward in rig local coords, so yaw = atan2(-dx, -dz))
          const desiredYaw = Math.atan2(-dx, -dz);
          let angleDiff = desiredYaw - rig.currentYaw;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          rig.currentYaw += angleDiff * Math.min(1, dt * 8);
          rig.walkPhase += dt * 7.8;

          // Standing / Walking Gait Kinematics
          rig.pelvis.position.y = 0.88 + Math.abs(Math.sin(rig.walkPhase)) * 0.035;
          const legSwing = Math.sin(rig.walkPhase) * 0.48;
          rig.leftHip.rotation.x = legSwing;
          rig.rightHip.rotation.x = -legSwing;
          rig.leftKnee.rotation.x = Math.max(0.05, -Math.cos(rig.walkPhase) * 0.45);
          rig.rightKnee.rotation.x = Math.max(0.05, Math.cos(rig.walkPhase) * 0.45);

          rig.leftShoulder.rotation.x = -legSwing * 0.65;
          rig.rightShoulder.rotation.x = legSwing * 0.65;
          rig.leftElbow.rotation.x = -0.3;
          rig.rightElbow.rotation.x = -0.3;
          rig.torso.rotation.x = 0.05;
          rig.head.rotation.y = Math.sin(elapsed * 1.4) * 0.08;
        } else {
          // Smoothly rotate to target facing angle
          let angleDiff = target.facingAngle - rig.currentYaw;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          rig.currentYaw += angleDiff * Math.min(1, dt * 6);

          if (target.mode === 'desk') {
            // Seated & Typing Pose
            rig.pelvis.position.y += (0.54 - rig.pelvis.position.y) * Math.min(1, dt * 8);
            rig.leftHip.rotation.x = -Math.PI * 0.46;
            rig.rightHip.rotation.x = -Math.PI * 0.46;
            rig.leftKnee.rotation.x = Math.PI * 0.46;
            rig.rightKnee.rotation.x = Math.PI * 0.46;

            rig.torso.rotation.x = -0.06;
            rig.leftShoulder.rotation.x = -0.68 + Math.sin(elapsed * 8.5 + rig.walkPhase) * 0.06;
            rig.rightShoulder.rotation.x = -0.68 + Math.cos(elapsed * 8.5 + rig.walkPhase) * 0.06;
            rig.leftElbow.rotation.x = -0.78 + Math.sin(elapsed * 12) * 0.12;
            rig.rightElbow.rotation.x = -0.78 + Math.cos(elapsed * 12) * 0.12;
            rig.head.rotation.y = Math.sin(elapsed * 0.9 + rig.walkPhase) * 0.24;
          } else {
            // Standing & Talking / Gesturing Pose
            rig.pelvis.position.y += (0.88 - rig.pelvis.position.y) * Math.min(1, dt * 8);
            rig.leftHip.rotation.x *= 0.85;
            rig.rightHip.rotation.x *= 0.85;
            rig.leftKnee.rotation.x *= 0.85;
            rig.rightKnee.rotation.x *= 0.85;

            const isSpeakingNow = activeSpeakerRef.current === role;
            rig.torso.rotation.x = 0;
            rig.leftShoulder.rotation.x = isSpeakingNow
              ? -0.35 + Math.sin(elapsed * 3.4) * 0.14
              : -0.08;
            rig.rightShoulder.rotation.x = isSpeakingNow
              ? -0.45 + Math.cos(elapsed * 3.8) * 0.18
              : -0.08;
            rig.leftElbow.rotation.x = isSpeakingNow ? -0.65 : -0.22;
            rig.rightElbow.rotation.x = isSpeakingNow
              ? -0.82 + Math.sin(elapsed * 4.2) * 0.2
              : -0.22;
            rig.head.rotation.y = isSpeakingNow
              ? Math.sin(elapsed * 1.8) * 0.22
              : Math.sin(elapsed * 0.8) * 0.1;
          }
        }

        rig.root.position.set(rig.currentX, 0, rig.currentZ);
        rig.root.rotation.y = rig.currentYaw;
      });
    }

    function updateProjectedSpeakerBubble(w: number, h: number) {
      const bubbleEl = speakerBubbleElRef.current;
      if (!bubbleEl) return;
      const speakerRig = rigs[activeSpeakerRef.current];
      headWorld.set(speakerRig.currentX, 1.85, speakerRig.currentZ);
      headWorld.project(camera);

      if (headWorld.z > 1) {
        bubbleEl.style.opacity = '0';
        return;
      }

      const px = Math.min(w - 135, Math.max(135, (headWorld.x * 0.5 + 0.5) * w));
      const py = Math.min(h - 70, Math.max(68, (-headWorld.y * 0.5 + 0.5) * h));
      bubbleEl.style.opacity = '1';
      bubbleEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      stepCharacters(dt, elapsed);
      controls.update();
      renderer.render(scene, camera);
      updateProjectedSpeakerBubble(
        renderer.domElement.clientWidth,
        renderer.domElement.clientHeight
      );

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envRT.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      Object.values(monitorTextures).forEach((mt) => mt?.texture.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const focusRoomCamera = useCallback((role: AgentRole) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (role === 'technical') {
      cam.position.set(10.5, 5.8, 3.6);
      ctrl.target.set(5.9, 1.0, -2.5);
    } else if (role === 'news') {
      cam.position.set(4.5, 5.8, 4.2);
      ctrl.target.set(0, 1.0, -2.3);
    } else {
      cam.position.set(-1.5, 5.8, 4.2);
      ctrl.target.set(-5.9, 1.0, -2.5);
    }
    ctrl.update();
  }, []);

  const empByRole = useMemo(() => {
    const map: Partial<
      Record<
        AgentRole,
        Pick<
          AIEmployeeData | PublicEmployeeSummary,
          'role' | 'name' | 'title' | 'active' | 'decisionsCount'
        >
      >
    > = {};
    employees.forEach((e) => {
      map[e.role] = e;
    });
    return map;
  }, [employees]);

  const dialogues = useMemo(() => {
    const px = activeSnapshot
      ? `$${activeSnapshot.price.toLocaleString('en-US', {
          maximumFractionDigits: activeSnapshot.decimals,
        })}`
      : 'السوق الحي';
    const rsi = activeSnapshot?.indicators.rsi14 ?? 50;
    const trend = activeSnapshot?.indicators.trend ?? 'متوازن';

    if (evaluatingSymbol) {
      return {
        technical: {
          short: `أفحص ${evaluatingSymbol} · ${px} (RSI ${rsi})`,
          full: `أقرأ الآن شموع ${evaluatingSymbol} عند ${px} (RSI ${rsi} · اتجاه ${trend}) وأطرح المستويات في الاجتماع.`,
        },
        news: {
          short: `أراجع أخبار ${evaluatingSymbol} الحية...`,
          full: `أتحقق عبر البحث الحي من أخبار وتدفقات ${evaluatingSymbol} لتأكيد الإشارة الفنية مع طارق.`,
        },
        executor: {
          short: `أجهّز الوقف والهدف لجدار المخاطر`,
          full: `أستقبل تقريري طارق ونورة لحساب وقف الخسارة والهدف وتمرير ${evaluatingSymbol} عبر جدار المخاطر.`,
        },
      };
    }

    if (latestDecision) {
      return {
        technical: {
          short: `${latestDecision.symbol}: ${verdictShortAr(latestDecision.technicalVerdict)} (RSI ${rsi})`,
          full: `رصدت على ${latestDecision.symbol}: «${latestDecision.technicalSummary.slice(0, 105)}${
            latestDecision.technicalSummary.length > 105 ? '...' : ''
          }»`,
        },
        news: {
          short: `أخبار ${latestDecision.symbol}: ${verdictShortAr(latestDecision.newsVerdict)}`,
          full: `ملخص الأخبار لـ ${latestDecision.symbol} (${verdictShortAr(
            latestDecision.newsVerdict
          )}): «${latestDecision.newsSummary.slice(0, 105)}${
            latestDecision.newsSummary.length > 105 ? '...' : ''
          }»`,
        },
        executor: {
          short: `إجماع ${latestDecision.consensusScore}% · ${verdictShortAr(latestDecision.finalAction)}`,
          full: `قرار ${latestDecision.symbol}: ${verdictShortAr(
            latestDecision.finalAction
          )} (إجماع ${latestDecision.consensusScore}%) — ${latestDecision.riskFirewallReason.slice(0, 92)}`,
        },
      };
    }

    return {
      technical: {
        short: activeSnapshot
          ? `أراقب ${activeSnapshot.symbol} · ${px}`
          : 'أراقب الشارتات الحية',
        full: activeSnapshot
          ? `أراقب ${activeSnapshot.symbol} على منصة ${activeSnapshot.exchange} عند ${px} (RSI ${rsi} · ${trend}).`
          : 'أراقب بنية الشموع والمؤشرات الكمية على Binance وAlpaca.',
      },
      news: {
        short: `أرصد أخبار ${activeSnapshot?.nameAr || targetSymbol}`,
        full: activeSnapshot
          ? `أتابع الأخبار العاجلة ومشاعر المستثمرين المؤثرة على ${activeSnapshot.nameAr} أولاً بأول.`
          : 'أمسح عناوين الأسواق وتدفقات السيولة لتنبيه طارق وفيصل.',
      },
      executor: {
        short:
          openTradesCount > 0
            ? `أدير ${openTradesCount} صفقات مفتوحة`
            : 'جدار المخاطر نشط 24/7',
        full:
          openTradesCount > 0
            ? `أدير ${openTradesCount} صفقات مفتوحة حالياً وأطبق قواعد وقف الخسارة وجني الأرباح بدقة.`
            : 'جاهز في محطة التنفيذ لمراقبة السيولة وضبط وقف الخسارة والأهداف.',
      },
    };
  }, [activeSnapshot, evaluatingSymbol, latestDecision, openTradesCount, targetSymbol]);

  const stations: Array<{
    role: AgentRole;
    beat: DialogueBeat;
    defaultName: string;
    defaultTitle: string;
    accentColor: string;
    borderColor: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      role: 'technical',
      beat: 0,
      defaultName: 'طارق المنصور',
      defaultTitle: 'المحلل الفني والكمي',
      accentColor: 'text-sky-400',
      borderColor: 'border-sky-500/70',
      icon: TrendingUp,
    },
    {
      role: 'news',
      beat: 1,
      defaultName: 'نورة العتيبي',
      defaultTitle: 'محللة الأخبار والمشاعر',
      accentColor: 'text-amber-400',
      borderColor: 'border-amber-500/70',
      icon: Newspaper,
    },
    {
      role: 'executor',
      beat: 2,
      defaultName: 'فيصل الحربي',
      defaultTitle: 'منفذ الصفقات والمخاطر',
      accentColor: 'text-emerald-400',
      borderColor: 'border-emerald-500/70',
      icon: ShieldCheck,
    },
  ];

  const activeSpeakerName =
    empByRole[activeSpeakerRole]?.name ||
    stations.find((s) => s.role === activeSpeakerRole)?.defaultName ||
    '';

  const activeSpeakerBorder =
    activeSpeakerRole === 'technical'
      ? 'border-sky-500/80'
      : activeSpeakerRole === 'news'
      ? 'border-amber-500/80'
      : 'border-emerald-500/80';

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
      {/* Office Header Toolbar */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            المكتب التفاعلي ثلاثي الأبعاد — غرف فريق «وكيل»
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {evaluatingSymbol
              ? `اجتماع مباشر الآن حول ${evaluatingSymbol} حول طاولة الإحاطة`
              : autoPilotActive
              ? `الفريق يعمل ويعقد جلساته حياً · يمكنك تدوير الكاميرا وتقريب المشهد بالماوس`
              : 'اسحب بالماوس لتدوير المشهد من زاوية الغرفة وقرّب بالعجلة لمتابعة الموظفين'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBriefingGathered((v) => !v);
              setManualBeat(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium border rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              briefingGathered
                ? 'bg-sky-950/60 border-sky-600 text-sky-200'
                : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>{briefingGathered ? 'عودة للمكاتب' : 'اجتماع في الممر'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetCameraFnRef.current()}
            className="px-3 py-1.5 text-xs font-medium bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>زاوية الغرفة الافتراضية</span>
          </button>

          {latestDecision && onInspectLatestLog && (
            <button
              type="button"
              onClick={onInspectLatestLog}
              className="px-3 py-1.5 text-xs font-medium bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              <span>آخر محضر</span>
            </button>
          )}

          {!readOnly && onRunCommittee && (
            <button
              type="button"
              onClick={() => onRunCommittee(targetSymbol)}
              disabled={Boolean(evaluatingSymbol)}
              className="px-3.5 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>عقد اجتماع على {targetSymbol}</span>
            </button>
          )}
        </div>
      </div>

      {/* 3D WebGL Viewport with Semantic DOM HUD */}
      <div className="relative w-full h-[460px] lg:h-[560px] bg-[#090D16] overflow-hidden">
        {webglUnavailable ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2 bg-[#0B1120]">
            <Eye className="w-8 h-8 text-sky-400" />
            <p className="text-sm font-medium text-white">
              متصفحك لا يدعم عرض WebGL ثلاثي الأبعاد حالياً
            </p>
            <p className="text-xs text-slate-400 max-w-md">
              يمكنك متابعة الحوار الحي وقراءات الموظفين الثلاثة كاملة في اللوحة أسفل هذا الإطار.
            </p>
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Top-Right Room Focus Selector HUD */}
        <div className="pointer-events-none absolute top-3 right-3 left-3 flex flex-wrap items-start justify-between gap-2 z-10">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-black/55 backdrop-blur-sm border border-white/10 rounded-md p-1">
            {stations.map((st) => {
              const emp = empByRole[st.role];
              const name = emp?.name || st.defaultName;
              const isSelected = activeStageBeat === st.beat;
              return (
                <button
                  key={st.role}
                  type="button"
                  onClick={() => {
                    setBriefingGathered(false);
                    setManualBeat((curr) => (curr === st.beat ? null : st.beat));
                    focusRoomCamera(st.role);
                  }}
                  className={`px-2.5 py-1.5 rounded text-xs transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-slate-800/95 text-white font-medium'
                      : 'text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="relative w-5 h-5 rounded overflow-hidden border border-slate-600 shrink-0">
                    <Image
                      src={AGENT_AVATARS[st.role]}
                      alt={name}
                      fill
                      sizes="20px"
                      className="object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span>{name}</span>
                  <span className="text-slate-500">·</span>
                  <span className={`text-[11px] ${st.accentColor}`}>
                    {zoneLabels[st.role]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:block bg-black/45 backdrop-blur-sm border border-white/10 rounded-md px-3 py-1.5 text-[11px] text-slate-300">
            اسحب للتدوير · عجلة الماوس للتقريب
          </div>
        </div>

        {/* 3D-Projected Floating Speech Callout Above Active Walking/Seated Employee */}
        {!webglUnavailable && (
          <div
            ref={speakerBubbleElRef}
            style={{ top: 0, left: 0, opacity: 0 }}
            className={`pointer-events-none absolute z-10 max-w-[230px] rounded-md px-3 py-2 bg-[#090D16]/90 backdrop-blur-sm border ${activeSpeakerBorder} shadow-xl transition-opacity duration-150`}
          >
            <p className="text-[10px] font-semibold text-slate-400 mb-0.5">
              {activeSpeakerName}
            </p>
            <p className="text-[11px] font-medium text-white leading-snug">
              {dialogues[activeSpeakerRole].short}
            </p>
          </div>
        )}
      </div>

      {/* Live Inter-Employee Dialogue Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-800 border-t border-slate-800 bg-[#111827]">
        {stations.map((station) => {
          const emp = empByRole[station.role];
          const name = emp?.name || station.defaultName;
          const title = emp?.title || station.defaultTitle;
          const isSpeaking = activeStageBeat === station.beat;
          const Icon = station.icon;

          return (
            <button
              key={station.role}
              type="button"
              onClick={() => {
                setBriefingGathered(false);
                setManualBeat((curr) => (curr === station.beat ? null : station.beat));
                focusRoomCamera(station.role);
              }}
              className={`p-4 text-right transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
                isSpeaking ? 'bg-[#151E32]' : 'hover:bg-[#131B2E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${station.accentColor}`} />
                  <span className="text-xs font-semibold text-white truncate">
                    {name}
                  </span>
                  <span className="text-slate-600 text-xs">·</span>
                  <span className="text-[11px] text-slate-400 truncate">
                    {title}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                  {emp?.decisionsCount ?? 0} قرار
                </span>
              </div>

              <p className="text-xs text-slate-200 leading-relaxed">
                {dialogues[station.role].full}
              </p>

              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums w-full">
                {station.role === 'technical' && (
                  <>
                    <span dir="ltr">{targetSymbol}</span>
                    <span className={station.accentColor}>
                      RSI {activeSnapshot?.indicators.rsi14 ?? '--'} ·{' '}
                      {activeSnapshot?.indicators.trend ?? 'متوازن'}
                    </span>
                  </>
                )}
                {station.role === 'news' && (
                  <>
                    <span className="truncate max-w-[170px]">
                      {latestDecision?.newsSources[0]
                        ? latestDecision.newsSources[0].split(' | ')[0]
                        : `متابعة ${activeSnapshot?.nameAr || targetSymbol}`}
                    </span>
                    <span className={station.accentColor}>
                      {latestDecision
                        ? `${latestDecision.newsSources.length} مصادر`
                        : 'مسح حي'}
                    </span>
                  </>
                )}
                {station.role === 'executor' && (
                  <>
                    <span>مراكز مفتوحة: {openTradesCount}</span>
                    <span className={station.accentColor}>{zoneLabels.executor}</span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
