export type Character = {
  id: string;
  name: string;
  dynasty: string;
  birthYear?: number;
  description: string;
  avatar?: string;
  background?: string;
};

// 人物数据
export const CHARACTERS: Character[] = [
  {
    id: 'libai',
    name: '李白',
    dynasty: '唐',
    birthYear: 701,
    description: '唐代伟大的浪漫主义诗人，被后人誉为“诗仙”。',
    avatar: '/poets/libai.jpg',
    background: '/backgrounds/libai.jpg',
  },
  // 可添加更多人物
];

export function getCharacterById(id: string): Character | undefined {
  return CHARACTERS.find((c) => c.id === id);
}
