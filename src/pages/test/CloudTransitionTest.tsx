import React, { useMemo, useState } from 'react';
import CloudTransition from '@/components/CloudTransition';

const CloudTransitionTest: React.FC = () => {
  const videos = useMemo(
    () => [
      { label: '李白', src: '/videos/bg/libai.mp4' },
      { label: '元稹', src: '/videos/bg/yuanzhen.mp4' },
    ],
    []
  );
  const [videoIndex, setVideoIndex] = useState(0);
  const [showTransition, setShowTransition] = useState(false);

  const handleStartTransition = () => {
    setShowTransition(true);
  };

  const handleCovered = () => {
    setVideoIndex((current) => (current === 0 ? 1 : 0));
    setShowTransition(false);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <video
        key={videos[videoIndex].src}
        autoPlay
        loop
        playsInline
        className="absolute inset-0 h-full w-full object-cover"
        src={videos[videoIndex].src}
      />

      <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45" />

      <div className="absolute left-8 top-8 z-10 rounded-full border border-white/30 bg-black/35 px-5 py-2 text-sm text-white shadow-lg backdrop-blur">
        当前底层视频：{videos[videoIndex].label}
      </div>

      <div className="absolute inset-x-0 bottom-12 z-10 flex justify-center">
        <button
          onClick={handleStartTransition}
          disabled={showTransition}
          className="rounded-full border border-white/40 bg-white/20 px-8 py-3 text-base font-semibold text-white shadow-xl backdrop-blur transition hover:bg-white/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {showTransition ? '转场中...' : `祥云转场到${videos[(videoIndex + 1) % videos.length].label}`}
        </button>
      </div>

      {showTransition && (
        <CloudTransition
          onCovered={handleCovered}
        />
      )}
    </div>
  );
};

export default CloudTransitionTest;
