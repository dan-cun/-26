import React, { useEffect, useMemo, useState } from 'react'
import { useBook } from '@/components/BookShell'
import { getCharacterById, type Character } from '@/poetry/characters'
import PoetAssistant from '@/components/PoetAssistant'

function formatUnlockDate(date: Date) {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}.${month}.${day}`
}

type SelectedPoet = {
  id?: string
  name: string
  avatar?: string
  dynasty?: string
}

type SpaceProfile = {
  name: string
  dynasty: string
  avatar: string
  alias: string
  years: string
  quote: string
  works: string[]
  traits: string[]
  description: string
}

const poetDataMap: Record<string, SpaceProfile> = {
  libai: {
    name: '李白',
    dynasty: '唐',
    avatar: '/avatars/libai.png',
    alias: '青莲居士',
    years: '701-762',
    quote: '举头望明月，低头思故乡。',
    works: ['静夜思', '将进酒', '蜀道难'],
    traits: ['浪漫', '豪放', '自然', '飘逸'],
    description:
      '李白，字太白，号青莲居士，唐代伟大的浪漫主义诗人，被后人誉为"诗仙"。其诗风豪放飘逸，想象丰富，语言流转自然。他擅长以奔放的笔调抒发情感，创作了大量歌颂祖国山河的诗篇，代表作有《将进酒》《蜀道难》等。与杜甫并称"李杜"。',
  },
  dufu: {
    name: '杜甫',
    dynasty: '唐',
    avatar: '/avatars/dufu.png',
    alias: '少陵野老',
    years: '712-770',
    quote: '无边落木萧萧下，不尽长江滚滚来。',
    works: ['春望', '茅屋为秋风所破歌', '三吏三别'],
    traits: ['现实', '忧国', '沉郁'],
    description:
      '杜甫，字子美，自号少陵野老，唐代伟大的现实主义诗人，与李白合称"李杜"，被后世尊为"诗圣"。其诗深刻反映了唐朝由盛转衰的社会现实，充满对国家命运和人民疾苦的关怀，风格沉郁顿挫，语言精炼含蓄，代表作有《春望》《三吏》《三别》等。杜甫一生颠沛流离，经历了安史之乱的动荡，诗作多寄托家国情怀，在中国文学史上影响深远。',
  },
  baijuyi: {
    name: '白居易',
    dynasty: '唐',
    avatar: '/avatars/baijuyi.png',
    alias: '香山居士',
    years: '772-846',
    quote: '离离原上草，一岁一枯荣。',
    works: ['长恨歌', '琵琶行', '赋得古原草送别'],
    traits: ['通俗', '叙事', '讽喻'],
    description:
      '白居易，字乐天，号香山居士，唐代著名诗人，倡导新乐府运动，主张诗歌要贴近现实，语言通俗易懂。其诗多反映社会问题和人民疾苦，代表作有《长恨歌》《琵琶行》等，叙事性强，情感真挚。白居易官至翰林学士，但因直言进谏被贬，晚年在洛阳香山寺隐居，留下大量脍炙人口的诗篇，对后世影响深远。',
  },
  censhen: {
    name: '岑参',
    dynasty: '唐',
    avatar: '/avatars/censhen.png',
    alias: '无',
    years: '约715-770',
    quote: '忽如一夜春风来，千树万树梨花开。',
    works: ['白雪歌送武判官归京', '逢入京使', '走马川行奉送封大夫出师西征'],
    traits: ['边塞', '豪迈', '奇丽', '壮美'],
    description:
      '岑参，唐代边塞诗人，与高适并称"高岑"，其诗以边塞生活为主要题材，风格雄奇瑰丽，气势磅礴，充满异域风情。代表作《白雪歌送武判官归京》以壮美的边塞风光和乐观的情感著称。岑参曾两次出塞，担任幕府书记，亲历边疆生活，诗作多描写大漠风光和军旅艰辛，对唐代边塞诗的发展有重要贡献。',
  },
  lihe: {
    name: '李贺',
    dynasty: '唐',
    avatar: '/avatars/lihe.png',
    alias: '鬼才',
    years: '790-816',
    quote: '黑云压城城欲摧，甲光向日金鳞开。',
    works: ['雁门太守行', '金铜仙人辞汉歌', '李凭箜篌引'],
    traits: ['诡谲', '想象', '悲凉', '奇崛'],
    description:
      '李贺，字长吉，唐代诗人，因其诗风奇诡独特而被称为"鬼才"。其诗多表现对人生无常的感慨，想象力丰富，语言瑰丽诡异，常以鬼神、梦境为题材，代表作有《雁门太守行》《金铜仙人辞汉歌》等。李贺才华横溢，但仕途不顺，英年早逝，年仅27岁，留下了许多充满奇幻色彩和悲凉情绪的诗篇。',
  },
  lisangyin: {
    name: '李商隐',
    dynasty: '唐',
    avatar: '/avatars/lisangyin.png',
    alias: '义山',
    years: '约813-约858',
    quote: '春蚕到死丝方尽，蜡炬成灰泪始干。',
    works: ['锦瑟', '无题', '夜雨寄北'],
    traits: ['朦胧', '爱情', '哀愁', '精工'],
    description:
      '李商隐，字义山，号玉溪生，唐代晚期著名诗人，以朦胧诗著称，诗风华丽精工，情感缠绵悱恻，常以象征和隐喻表达复杂的情感，代表作有《锦瑟》《无题》等。其爱情诗尤为出色，常寄托个人身世之感，语言精美而意境深远。李商隐仕途坎坷，卷入党争，郁郁不得志，诗作多流露出失意与哀愁。',
  },
  menghaoran: {
    name: '孟浩然',
    dynasty: '唐',
    avatar: '/avatars/menghaoran.png',
    alias: '无',
    years: '689-740',
    quote: '春眠不觉晓，处处闻啼鸟。',
    works: ['春晓', '过故人庄', '望洞庭湖赠张丞相'],
    traits: ['田园', '清新', '淡泊', '自然'],
    description:
      '孟浩然，唐代田园诗人，与王维并称"王孟"，其诗以田园山水为主要题材，风格清新自然，语言朴素，意境恬淡，代表作有《春晓》《过故人庄》等。孟浩然一生多隐居，不慕功名，喜游历山水，诗作多表现对自然的热爱和对隐逸生活的向往，在唐代田园诗派中占有重要地位。',
  },
  wangchangling: {
    name: '王昌龄',
    dynasty: '唐',
    avatar: '/avatars/wangchangling.png',
    alias: '诗家天子',
    years: '约698-约756',
    quote: '秦时明月汉时关，万里长征人未还。',
    works: ['出塞', '芙蓉楼送辛渐', '长信怨'],
    traits: ['边塞', '送别', '雄浑'],
    description:
      '王昌龄，唐代诗人，被誉为“七绝圣手”，其诗以边塞和送别题材最为著名，风格雄浑高亢，意境深远，代表作有《出塞》《芙蓉楼送辛渐》等。其边塞诗气势磅礴，充满家国情怀，送别诗则情感真挚，语言精练。王昌龄曾任江宁丞等职，后因安史之乱遇难，诗作在唐代享有盛誉。',
  },
  wangwei: {
    name: '王维',
    dynasty: '唐',
    avatar: '/avatars/wangwei.png',
    alias: '摩诘居士',
    years: '699-759',
    quote: '大漠孤烟直，长河落日圆。',
    works: ['使至塞上', '山居秋暝', '辋川闲居赠裴秀才迪'],
    traits: ['山水', '禅意', '空灵', '画意'],
    description:
      '王维，字摩诘，号摩诘居士，唐代诗人、画家，与孟浩然并称"王孟"，被誉为"诗佛"。其诗以山水田园为主要题材，风格清幽空灵，充满禅意，代表作有《使至塞上》《山居秋暝》等。王维精通音乐和绘画，诗画结合，意境深远，晚年隐居辋川，诗作多表现对自然的感悟和对隐逸生活的追求。',
  },
  yuanzhen: {
    name: '元稹',
    dynasty: '唐',
    avatar: '/avatars/yuanzhen.png',
    alias: '微之',
    years: '779-831',
    quote: '曾经沧海难为水，除却巫山不是云。',
    works: ['离思五首', '遣悲怀三首', '行宫'],
    traits: ['爱情', '悼亡', '新乐府'],
    description:
      '元稹，字微之，唐代诗人，与白居易齐名，合称“元白”，倡导新乐府运动，主张诗歌反映社会现实。其诗多表现爱情和悼亡之情，语言通俗，情感深挚，代表作有《离思五首》《遣悲怀三首》等。元稹早年与韦丛的爱情故事广为流传，诗作中常流露出对亡妻的深切怀念，同时也创作了许多反映民间的乐府诗。',
  },
  yuxuanji: {
    name: '鱼玄机',
    dynasty: '唐',
    avatar: '/avatars/yuxuanji.png',
    alias: '无',
    years: '约844-约871',
    quote: '易求无价宝，难得有情郎。',
    works: ['赠邻女', '卖残牡丹', '寄李亿员外'],
    traits: ['女性', '爱情', '悲剧', '才情'],
    description:
      '鱼玄机，唐代女诗人，才华出众，容貌美丽，诗风清丽，情感真挚，多表现女性对爱情的渴望与失落，代表作有《赠邻女》等。其人生充满悲剧色彩，先为李亿妾，后出家为道士，晚年因嫉妒杀人被处死，年仅二十余岁。鱼玄机的诗作在唐代女性文学中独树一帜，展现了女性在封建社会中的情感与无奈。',
  },
}

function getSelectedPoet(): SelectedPoet {
  try {
    const saved = JSON.parse(localStorage.getItem('achievement_selected_poet') || 'null')
    if (saved?.name) return saved
  } catch {}
  return { id: 'libai', name: '李白', avatar: '/avatars/libai.png', dynasty: '唐' }
}

function buildGenericProfile(poet: SelectedPoet): SpaceProfile {
  const poetId = poet.id || 'libai'
  
  // 文本长度限制函数
  const limitText = (text: string, maxLength: number): string => {
    if (text.length <= maxLength) return text
    return text.substring(0, maxLength - 3) + '...'
  }

  // 首先检查poetDataMap中的预设数据
  const preset = poetDataMap[poetId] || poetDataMap[poet.name]
  if (preset) {
    return {
      name: preset.name,
      dynasty: preset.dynasty,
      avatar: poet.avatar || preset.avatar,
      alias: limitText(preset.alias, 6),
      years: limitText(preset.years, 10),
      quote: limitText(preset.quote, 20),
      works: preset.works.map((work: string) => limitText(work, 8)),
      traits: preset.traits.map((trait: string) => limitText(trait, 4)),
      description: limitText(preset.description, 150)
    }
  }

  // 为没有预设数据的诗人提供基本fallback
  const fallbackData: Record<string, Partial<SpaceProfile>> = {
    '李白': {
      alias: '青莲居士',
      years: '701-762',
      quote: '举头望明月，低头思故乡。',
      works: ['静夜思', '将进酒', '蜀道难'],
      traits: ['浪漫', '豪放', '自然', '飘逸'],
      description: '李白，字太白，号青莲居士，唐代伟大的浪漫主义诗人，被后人誉为"诗仙"。其诗风豪放飘逸，想象丰富，语言流转自然。他擅长以奔放的笔调抒发情感，创作了大量歌颂祖国山河的诗篇，代表作有《将进酒》《蜀道难》等。'
    },
    '白居易': {
      alias: '香山居士',
      years: '772-846',
      quote: '离离原上草，一岁一枯荣。',
      works: ['长恨歌', '琵琶行', '赋得古原草送别'],
      traits: ['通俗', '叙事', '讽喻', '忧民'],
      description: '白居易，字乐天，号香山居士，唐代著名诗人，倡导新乐府运动，主张诗歌贴近现实，语言通俗易懂。其诗多反映社会问题，代表作有《长恨歌》《琵琶行》等。'
    },
    '杜甫': {
      alias: '少陵野老',
      years: '712-770',
      quote: '无边落木萧萧下，不尽长江滚滚来。',
      works: ['春望', '茅屋为秋风所破歌', '三吏三别'],
      traits: ['现实', '忧国', '沉郁', '仁爱'],
      description: '杜甫，字子美，自号少陵野老，唐代现实主义诗人，与李白合称"李杜"，被后世尊为"诗圣"。其诗反映唐朝社会现实，充满家国情怀，风格沉郁顿挫，代表作有《春望》《三吏》《三别》等。'
    },
    '王维': {
      alias: '摩诘居士',
      years: '699-759',
      quote: '大漠孤烟直，长河落日圆。',
      works: ['使至塞上', '山居秋暝', '辋川闲居赠裴秀才迪'],
      traits: ['山水', '禅意', '空灵', '画意'],
      description: '王维，字摩诘，号摩诘居士，唐代诗人、画家，与孟浩然并称"王孟"，被誉为"诗佛"。其诗以山水田园为题材，风格清幽空灵，充满禅意，代表作有《使至塞上》《山居秋暝》等。'
    },
    '岑参': {
      alias: '无',
      years: '约715-770',
      quote: '忽如一夜春风来，千树万树梨花开。',
      works: ['白雪歌送武判官归京', '逢入京使', '走马川行奉送封大夫出师西征'],
      traits: ['边塞', '豪迈', '奇丽', '壮美'],
      description: '岑参，唐代边塞诗人，与高适并称"高岑"，其诗以边塞生活为题材，风格雄奇瑰丽，气势磅礴。代表作《白雪歌送武判官归京》以壮美的边塞风光著称。岑参曾两次出塞，诗作多描写大漠风光和军旅艰辛。'
    },
    '李贺': {
      alias: '鬼才',
      years: '790-816',
      quote: '黑云压城城欲摧，甲光向日金鳞开。',
      works: ['雁门太守行', '金铜仙人辞汉歌', '李凭箜篌引'],
      traits: ['诡谲', '想象', '悲凉', '奇崛'],
      description: '李贺，字长吉，唐代诗人，因其诗风奇诡独特而被称为"鬼才"。其诗多表现人生无常，想象力丰富，语言瑰丽诡异，常以鬼神、梦境为题材，代表作有《雁门太守行》《金铜仙人辞汉歌》等。李贺英年早逝，年仅27岁。'
    },
    '李商隐': {
      alias: '义山',
      years: '约813-约858',
      quote: '春蚕到死丝方尽，蜡炬成灰泪始干。',
      works: ['锦瑟', '无题', '夜雨寄北'],
      traits: ['朦胧', '爱情', '哀愁', '精工'],
      description: '李商隐，字义山，号玉溪生，唐代晚期诗人，以朦胧诗著称，诗风华丽精工，情感缠绵悱恻，常以象征和隐喻表达复杂情感，代表作有《锦瑟》《无题》等。其爱情诗尤为出色，仕途坎坷，诗作多流露失意与哀愁。'
    },
    '孟浩然': {
      alias: '无',
      years: '689-740',
      quote: '春眠不觉晓，处处闻啼鸟。',
      works: ['春晓', '过故人庄', '望洞庭湖赠张丞相'],
      traits: ['田园', '清新', '淡泊', '自然'],
      description: '孟浩然，唐代田园诗人，与王维并称"王孟"，其诗以田园山水为题材，风格清新自然，语言朴素，意境恬淡，代表作有《春晓》《过故人庄》等。孟浩然一生多隐居，不慕功名，诗作多表现对自然的热爱。'
    },
    '王昌龄': {
      alias: '诗家天子',
      years: '约698-约756',
      quote: '秦时明月汉时关，万里长征人未还。',
      works: ['出塞', '芙蓉楼送辛渐', '长信怨'],
      traits: ['边塞', '送别', '雄浑', '深情'],
      description: '王昌龄，唐代诗人，被誉为"七绝圣手"，其诗以边塞和送别题材最为著名，风格雄浑高亢，意境深远，代表作有《出塞》《芙蓉楼送辛渐》等。其边塞诗气势磅礴，充满家国情怀，送别诗情感真挚。'
    },
    '元稹': {
      alias: '微之',
      years: '779-831',
      quote: '曾经沧海难为水，除却巫山不是云。',
      works: ['离思五首', '遣悲怀三首', '行宫'],
      traits: ['爱情', '悼亡', '新乐府', '深情'],
      description: '元稹，字微之，唐代诗人，与白居易齐名，合称"元白"，倡导新乐府运动，主张诗歌反映社会现实。其诗多表现爱情和悼亡之情，语言通俗，情感深挚，代表作有《离思五首》《遣悲怀三首》等。'
    },
    '鱼玄机': {
      alias: '无',
      years: '约844-约871',
      quote: '易求无价宝，难得有情郎。',
      works: ['赠邻女', '卖残牡丹', '寄李亿员外'],
      traits: ['女性', '爱情', '悲剧', '才情'],
      description: '鱼玄机，唐代女诗人，才华出众，诗风清丽，情感真挚，多表现女性对爱情的渴望与失落，代表作有《赠邻女》等。其人生充满悲剧色彩，先为李亿妾，后出家为道士，晚年因嫉妒杀人被处死。'
    }
  }
  
  const specificFallback = fallbackData[poet.name]
  if (specificFallback) {
    return {
      name: poet.name,
      dynasty: poet.dynasty || '唐',
      avatar: poet.avatar || `/poets/${poetId}.jpg`,
      alias: limitText(specificFallback.alias || '诗坛故人', 6),
      years: limitText(specificFallback.years || '待考', 10),
      quote: limitText(specificFallback.quote || '一诗一世界，一步一山河', 20),
      works: (specificFallback.works || ['待补充代表作']).map((work: string) => limitText(work, 8)),
      traits: (specificFallback.traits || ['诗心', '风骨']).map((trait: string) => limitText(trait, 4)),
      description: limitText(specificFallback.description || `${poet.name}的诗人空间已解锁`, 150)
    } as SpaceProfile
  }
  
  return {
    name: poet.name,
    dynasty: poet.dynasty || '古代',
    avatar: poet.avatar || `/poets/${poetId}.jpg`,
    alias: limitText('诗坛故人', 6),
    years: limitText('待考', 10),
    quote: limitText('一诗一世界，一步一山河', 20),
    works: ['待补充代表作', '解锁更多足迹', '继续探索'].map(work => limitText(work, 8)),
    traits: ['诗心', '风骨', '山河', '文脉'].map(trait => limitText(trait, 4)),
    description: limitText(`${poet.name}的诗人空间已解锁。这里会沿用李白私人空间的图鉴结构，展示头像、履历、代表作品、性格标签与解锁印章。`, 150),
  }
}

const LiBaiSpace: React.FC = () => {
  const { flipTo } = useBook()
  const selectedPoet = useMemo(() => getSelectedPoet(), [])
  const [profile, setProfile] = useState<SpaceProfile>(() => buildGenericProfile(selectedPoet))
  const [isLoading, setIsLoading] = useState(true)
  const character = useMemo<Character>(() => {
    const libai = getCharacterById('libai')
    return {
      id: selectedPoet.name === '李白' ? 'libai' : selectedPoet.name,
      name: profile.name,
      dynasty: profile.dynasty,
      description: profile.description,
      avatar: profile.avatar,
      background: libai?.background,
    }
  }, [profile, selectedPoet.name])
  const [unlockDate, setUnlockDate] = useState('')
  const [background, setBackground] = useState('/backgrounds/moonningt.jpg')

  useEffect(() => {
    const storageKey = `poet_space_${profile.name}_unlocked_at`
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      setUnlockDate(saved)
      return
    }
    const today = formatUnlockDate(new Date())
    localStorage.setItem(storageKey, today)
    setUnlockDate(today)
  }, [profile.name])

  useEffect(() => {
    const qs = new URLSearchParams({
      poetName: profile.name,
      dynasty: profile.dynasty,
      experience: `${profile.description} ${profile.quote} ${profile.works.join(' ')}`,
    })
    fetch(`/api/poet/achievement-background?${qs.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res?.data?.background) setBackground(String(res.data.background))
      })
      .catch(() => setBackground('/backgrounds/moonningt.jpg'))
  }, [profile])

  useEffect(() => {
    const fetchPoetProfile = async () => {
      try {
        setIsLoading(true)
        const qs = new URLSearchParams({
          poetName: selectedPoet.name,
          dynasty: selectedPoet.dynasty || '唐',
        })
        const response = await fetch(`/api/poet/profile?${qs.toString()}`)
        const result = await response.json()
        
        if (result.success && result.data) {
          // 检查返回的数据是否是通用占位符
          const isGenericData = 
            result.data.alias === '诗坛故人' ||
            result.data.years === '待考' ||
            result.data.quote === '一诗一世界，一步一山河' ||
            (result.data.works && result.data.works.includes('待补充代表作'))
          
          if (isGenericData) {
            // 使用fallback数据
            const fallbackProfile = buildGenericProfile(selectedPoet)
            setProfile(fallbackProfile)
          } else {
            // 使用API返回的数据
            const newProfile: SpaceProfile = {
              name: result.data.name,
              dynasty: result.data.dynasty,
              avatar: selectedPoet.avatar || `/poets/${selectedPoet.id || selectedPoet.name}.jpg`,
              alias: result.data.alias,
              years: result.data.years,
              quote: result.data.quote,
              works: result.data.works,
              traits: result.data.traits,
              description: result.data.description,
            }
            setProfile(newProfile)
          }
        }
      } catch (error) {
        console.error('Failed to fetch poet profile:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchPoetProfile()
  }, [selectedPoet])

  return (
    <div className="h-screen w-screen fixed inset-0 overflow-hidden bg-cover bg-center" style={{ backgroundImage: `url(${background})` }}>
      <PoetAssistant poet={character} welcomeText={`我是你的学习助手，有什么关于${profile.name}想了解的可以问我`} />
      <div className="absolute inset-0 bg-black/50" />

      <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-30 pointer-events-none">
        <button onClick={() => flipTo('achieve')} className="pointer-events-auto text-white bg-white/10 hover:bg-white/20 backdrop-blur-sm rounded-full px-4 py-2 transition-colors border border-white/15">
          返回成就墙
        </button>
        <h2 className="pointer-events-auto text-white bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 border border-white/15">{profile.name}的私人空间</h2>
      </div>

      <div className="relative z-10 h-screen px-8 pt-20 pb-16 text-white">
        <div className="h-full max-w-[1280px] mx-auto rounded-[40px] border border-white/10 bg-white/5 backdrop-blur-md shadow-[0_24px_80px_rgba(0,0,0,0.35)] overflow-y-auto">
          {isLoading ? (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
                <div className="text-white/80">正在加载诗人信息...</div>
              </div>
            </div>
          ) : (
            <div className="h-full grid grid-cols-[0.9fr_1.1fr]">
            <div className="h-full flex flex-col justify-center items-center px-10 py-12 border-r border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.02))] overflow-y-auto">
              <div className="w-[340px] max-w-full rounded-[34px] overflow-hidden border border-white/15 bg-white/5 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
                <img
                  src={profile.avatar}
                  alt={profile.name}
                  className="w-full h-[420px] object-cover"
                />
              </div>

              <div className="mt-8 text-center">
                <div className="text-base uppercase tracking-[0.45em] text-white/45 mb-3">Character Profile</div>
                <h1 className="text-6xl font-bold mb-6">{profile.name}</h1>
                <div className="grid grid-cols-1 gap-3 text-base min-w-[280px]">
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 flex items-center justify-between">
                    <span className="text-white/55 text-base">姓名</span>
                    <span className="font-semibold text-base">{profile.name}</span>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 flex items-center justify-between">
                    <span className="text-white/55 text-base">号</span>
                    <span className="font-semibold text-base">{profile.alias}</span>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 flex items-center justify-between">
                    <span className="text-white/55 text-base">生卒年</span>
                    <span className="font-semibold text-base">{profile.years}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="h-full flex flex-col px-10 py-12 overflow-y-auto">
              <div className="mb-8">
                <div className="text-base tracking-[0.35em] uppercase text-amber-200/60 mb-4">Legendary Poet</div>
                <h2 className="text-6xl font-bold text-white mb-4">{profile.name}</h2>
                <div className="rounded-[28px] border border-amber-300/20 bg-amber-300/10 px-6 py-5">
                  <div className="text-sm tracking-[0.35em] uppercase text-amber-200/60 mb-2">千古绝句</div>
                  <p className="text-3xl font-semibold text-amber-50 leading-relaxed">{profile.quote}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div className="rounded-[28px] border border-white/10 bg-white/5 p-6">
                  <div className="text-sm tracking-[0.3em] uppercase text-white/45 mb-4">代表作品</div>
                  <div className="space-y-3 text-lg text-white/90">
                    {profile.works.map((work) => <div key={work}>{work}</div>)}
                  </div>
                </div>

                <div className="rounded-[28px] border border-white/10 bg-white/5 p-6">
                  <div className="text-sm tracking-[0.3em] uppercase text-white/45 mb-4">人物性格</div>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {profile.traits.map((trait) => (
                      <span key={trait} className="px-3 py-1.5 rounded-full bg-sky-400/15 border border-sky-300/20 text-sky-100 text-base">{trait}</span>
                    ))}
                  </div>
                  <p className="text-lg text-white/80 leading-7">
                    {profile.description}
                  </p>
                </div>
              </div>

              <div className="mt-auto pt-8 flex items-end justify-between gap-6">
                <div className="max-w-lg rounded-[28px] border border-white/10 bg-white/5 px-6 py-5">
                  <div className="text-sm tracking-[0.3em] uppercase text-white/45 mb-2">人物介绍</div>
                  <p className="text-lg text-white/80 leading-7">
                    {profile.description}
                  </p>
                </div>

                <div className="shrink-0 rounded-full border-2 border-red-300/70 text-red-200 w-[148px] h-[148px] flex flex-col items-center justify-center rotate-[-12deg] bg-red-400/10 shadow-[0_12px_40px_rgba(127,29,29,0.28)]">
                  <div className="text-sm tracking-[0.25em]">图鉴解锁</div>
                  <div className="mt-2 text-2xl font-bold">{profile.name}</div>
                  <div className="mt-2 text-base">{unlockDate || '----.--.--'}</div>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>
      </div>

    </div>
  )
}

export default LiBaiSpace
