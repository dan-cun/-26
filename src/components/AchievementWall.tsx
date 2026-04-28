import React, { useState } from 'react';
import { useBook } from './BookShell';
import { getCharacterById } from '@/poetry/characters';

const AchievementWall: React.FC = () => {
  const { flipTo } = useBook();
  const [selectedCharacter, setSelectedCharacter] = useState<string | null>(null);
  const character = selectedCharacter ? getCharacterById(selectedCharacter) : null;

  const handleCharacterClick = (characterId: string) => {
    setSelectedCharacter(characterId);
    // 模拟镜头快速拉近效果
    setTimeout(() => {
      flipTo('libaiSpace');
    }, 500); // 缩短时间以实现快速拉近效果，0.5秒的镜头拉近动画
  };

  return (
    <div className="h-full flex flex-col items-center justify-center p-6 relative">
      <h1 className="text-3xl font-bold text-amber-900 mb-8">成就墙</h1>
      <div className="grid grid-cols-3 gap-8">
        {/* 示例：李白头像 */}
        <button 
          className="w-24 h-24 rounded-full overflow-hidden border-4 border-amber-300 transform transition-transform duration-500 hover:scale-110"
          onClick={() => handleCharacterClick('libai')}
          style={{ backgroundImage: `url(${getCharacterById('libai')?.avatar || '/avatars/placeholder.jpg'})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          <div className="w-full h-full flex items-end justify-center pb-2">
            <span className="text-white bg-black/60 text-sm px-2 py-1 rounded">李白</span>
          </div>
        </button>
        {/* 可以添加更多人物 */}
      </div>
      
      {/* 镜头拉近效果和转场占位符 */}
      {selectedCharacter && (
        <div 
          className="absolute inset-0 bg-black/75 flex items-center justify-center z-50 transition-opacity duration-500"
          style={{ opacity: selectedCharacter ? 1 : 0 }}
        >
          <div className="text-white text-xl">转场效果占位符 - 进入 {character?.name} 的私人空间</div>
        </div>
      )}
    </div>
  );
};

export default AchievementWall;
