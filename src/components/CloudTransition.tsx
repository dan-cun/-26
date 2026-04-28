import React, { CSSProperties, useEffect, useMemo, useState } from 'react';

const CLOUD_IMAGES = [
  '/props/cloud_dense_01_clean.png',
  '/props/cloud_dense_02_clean.png',
  '/props/cloud_ribbon_01_clean.png',
  '/props/cloud_ribbon_02_clean.png',
  '/props/cloud_soft_01_clean.png',
  '/props/cloud_soft_02_clean.png',
];

type CloudDirection = 'left-to-right' | 'right-to-left' | 'float';

type CloudData = {
  id: number;
  src: string;
  top: string;
  width: string;
  scale: number;
  opacity: number;
  delay: string;
  duration: string;
  direction: CloudDirection;
  fromX: string;
  toX: string;
  fromY: string;
  toY: string;
  zIndex: number;
};

type CloudStyle = CSSProperties & {
  '--cloud-opacity': number;
  '--cloud-scale': number;
  '--cloud-from-x': string;
  '--cloud-to-x': string;
  '--cloud-from-y': string;
  '--cloud-to-y': string;
};

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

const generateClouds = (count: number): CloudData[] => {
  const clouds: CloudData[] = [];
  const usedPositions = new Set<string>();

  for (let index = 0; index < count; index++) {
    const directionRoll = Math.random();
    const direction: CloudDirection =
      directionRoll < 0.42 ? 'left-to-right' : directionRoll < 0.84 ? 'right-to-left' : 'float';
    const scale = randomBetween(0.55, 1.35);
    const fromY = `${randomBetween(-8, 8)}vh`;
    const toY = `${randomBetween(-5, 5)}vh`;
    let top: string;
    let positionKey: string;
    do {
      top = `${randomBetween(0, 100)}%`;
      positionKey = `${top}`;
    } while (usedPositions.has(positionKey) && clouds.length < count);
    usedPositions.add(positionKey);

    clouds.push({
      id: index,
      src: CLOUD_IMAGES[index % CLOUD_IMAGES.length],
      top,
      width: `${randomBetween(34, 72)}vw`,
      scale,
      opacity: randomBetween(0.9, 1.1),
      delay: `${randomBetween(0, 3.0)}s`,
      duration: `${randomBetween(10.0, 14.0)}s`,
      direction,
      fromX: '0vw',
      toX: `${randomBetween(-10, 10)}vw`,
      fromY: '0vh',
      toY,
      zIndex: Math.round(scale * 10),
    });
  }

  return clouds;
};

type CloudTransitionProps = {
  onCovered?: () => void;
  onComplete?: () => void;
};

const CloudTransition: React.FC<CloudTransitionProps> = ({ onCovered, onComplete }) => {
  const [isActive, setIsActive] = useState(false);
  const cloudsData = useMemo(() => generateClouds(150), []);

  useEffect(() => {
    const startTimer = window.setTimeout(() => setIsActive(true), 50);
    const coveredTimer = window.setTimeout(() => {
      if (onCovered) onCovered();
    }, 1500); 
    const timer = setTimeout(() => {
      setIsActive(false);
      if (onComplete) onComplete();
    }, 4000); 

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(coveredTimer);
      window.clearTimeout(timer);
    };
  }, [onCovered, onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden transition-opacity duration-700 pointer-events-none ${
        isActive ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className="absolute inset-0 bg-white transition-opacity duration-[2000ms] ease-in-out"
        style={{ opacity: isActive ? 1 : 0 }}
      />

      <div className="absolute inset-0">
        {cloudsData.map((cloud) => (
          <img
            key={cloud.id}
            src={cloud.src}
            alt=""
            draggable={false}
            className="absolute select-none will-change-transform"
            style={{
              top: cloud.top,
              left: `${randomBetween(0, 100)}%`,
              width: cloud.width,
              opacity: 0,
              zIndex: cloud.zIndex,
              '--cloud-opacity': cloud.opacity,
              '--cloud-scale': cloud.scale,
              '--cloud-from-x': '0vw',
              '--cloud-to-x': '0vw',
              '--cloud-from-y': '0vh',
              '--cloud-to-y': '0vh',
              animation: isActive
                ? `xiangyunCloudDrift ${cloud.duration} ${cloud.delay} ease-in-out forwards`
                : 'none',
              transform: `translate3d(0vw, 0vh, 0) scale(${cloud.scale})`,
            } as CloudStyle}
          />
        ))}
      </div>
    </div>
  );
};

export default CloudTransition;
