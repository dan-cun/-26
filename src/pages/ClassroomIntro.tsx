import React, { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CloudTransition from '../components/CloudTransition';

/**
 * 沉浸式课堂开场页（视频驱动）
 *
 * 阶段 0: 播放 1.mp4（教室场景），结束后暂停在最后一帧，显示可点击的本子热区
 * 阶段 1: 播放 2.mp4（翻书转场动画）
 * 阶段 2: 祥云转场 → 跳转至引导页
 */

type Stage = 0 | 1 | 2

export default function ClassroomIntro() {
  const navigate = useNavigate()
  const [stage, setStage] = useState<Stage>(0)
  const [video1Ended, setVideo1Ended] = useState(false)
  const [fadingOut, setFadingOut] = useState(false)
  const video1Ref = useRef<HTMLVideoElement | null>(null)
  const video2Ref = useRef<HTMLVideoElement | null>(null)

  // 视频 1 播放结束 → 暂停在最后一帧，显示点击热区
  const onVideo1Ended = useCallback(() => {
    setVideo1Ended(true)
  }, [])

  // 点击本子 → 进入阶段 1，播放视频 2
  const handleClickBook = useCallback(() => {
    if (stage !== 0 || !video1Ended) return
    setStage(1)
    // 短暂延迟确保 DOM 已挂载视频 2
    requestAnimationFrame(() => {
      video2Ref.current?.play().catch(() => {})
    })
  }, [stage, video1Ended])

  // 视频 2 播放结束 → 白屏淡出后跳转
  const onVideo2Ended = useCallback(() => {
    setStage(2)
    setFadingOut(true)
    setTimeout(() => {
      navigate('/book')
    }, 700)
  }, [navigate])

  return (
    <div className="fixed inset-0 z-50 overflow-hidden select-none bg-black">
      {/* ====== 阶段 0: 视频 1（教室场景） ====== */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          stage >= 1 ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <video
          ref={video1Ref}
          src="/videos/1.mp4"
          className="w-full h-full object-cover"
          autoPlay
          muted
          playsInline
          onEnded={onVideo1Ended}
        />

        {/* 课本上的闪烁光点（视频 1 结束后显示） */}
        {video1Ended && (
          <button
            onClick={handleClickBook}
            className="absolute cursor-pointer"
            style={{
              left: '50%',
              top: '78%',
              transform: 'translate(-50%, -50%)',
            }}
            aria-label="点击课本开始"
          >
            {/* 核心亮点 */}
            <div className="relative w-5 h-5">
              {/* 外层光晕扩散 */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: 'radial-gradient(circle, rgba(255,255,220,0.9) 0%, rgba(255,230,150,0.4) 40%, transparent 70%)',
                  animation: 'glowPulse 1.6s ease-in-out infinite',
                  width: '60px',
                  height: '60px',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                }}
              />
              {/* 中层光圈 */}
              <div
                className="absolute rounded-full"
                style={{
                  background: 'radial-gradient(circle, rgba(255,255,200,0.8) 0%, rgba(255,220,100,0.3) 50%, transparent 70%)',
                  animation: 'glowPulse 1.6s ease-in-out infinite 0.3s',
                  width: '36px',
                  height: '36px',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                }}
              />
              {/* 核心星点 */}
              <div
                className="absolute rounded-full"
                style={{
                  background: 'radial-gradient(circle, #fff 0%, rgba(255,250,200,0.95) 30%, rgba(255,230,120,0.6) 60%, transparent 100%)',
                  animation: 'starTwinkle 1.2s ease-in-out infinite',
                  width: '14px',
                  height: '14px',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  boxShadow: '0 0 12px 4px rgba(255,240,160,0.8), 0 0 30px 8px rgba(255,220,100,0.4)',
                }}
              />
              {/* 十字星芒 */}
              <div
                className="absolute"
                style={{
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '2px',
                  height: '28px',
                  background: 'linear-gradient(transparent, rgba(255,255,220,0.9) 40%, rgba(255,255,220,0.9) 60%, transparent)',
                  animation: 'starTwinkle 1.2s ease-in-out infinite',
                }}
              />
              <div
                className="absolute"
                style={{
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '28px',
                  height: '2px',
                  background: 'linear-gradient(transparent, rgba(255,255,220,0.9) 40%, rgba(255,255,220,0.9) 60%, transparent)',
                  animation: 'starTwinkle 1.2s ease-in-out infinite',
                }}
              />
            </div>

            {/* CSS 动画 */}
            <style>{`
              @keyframes glowPulse {
                0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(0.8); }
                50% { opacity: 1; transform: translate(-50%, -50%) scale(1.2); }
              }
              @keyframes starTwinkle {
                0%, 100% { opacity: 0.6; transform: translate(-50%, -50%) scale(0.85); }
                50% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
              }
            `}</style>
          </button>
        )}
      </div>

      {/* ====== 阶段 1: 视频 2（翻书转场） ====== */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          stage >= 1 && stage < 2 ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <video
          ref={video2Ref}
          src="/videos/2.mp4"
          className="w-full h-full object-cover"
          muted
          playsInline
          onEnded={onVideo2Ended}
        />
      </div>

      {/* ====== 阶段 2: 祥云转场 ====== */}
      {/* 注释掉祥云转场，默认不使用，除非特别强调 */}
      {/* {stage === 2 && fadingOut && (
        <CloudTransition
          onComplete={() => navigate('/book')}
        />
      )} */}

      {/* ====== 阶段 2: 白屏淡出（备用） ====== */}
      <div
        className={`absolute inset-0 bg-white transition-opacity duration-700 ${
          fadingOut ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />
    </div>
  )
}
