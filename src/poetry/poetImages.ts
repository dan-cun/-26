export type PoetImage = {
  poetId: string;
  poetName: string;
  avatarPath?: string; // 头像图片路径
  backgroundPath?: string; // 背景图片路径
};

// 诗人图片数据
export const POET_IMAGES: PoetImage[] = [
  {
    poetId: 'libai',
    poetName: '李白',
    avatarPath: '', // 后期可添加具体路径
    backgroundPath: '/backgrounds/libai.jpg',
  },
  // 可添加更多诗人的图片信息
];

export function getPoetImageById(poetId: string): PoetImage | undefined {
  return POET_IMAGES.find((p) => p.poetId === poetId);
}
