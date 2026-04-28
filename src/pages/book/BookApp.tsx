import React from 'react'
import BookShell from '@/components/BookShell'
import { HubLeft, HubRight } from './HubPages'
import { SelectLeft, SelectRight } from './SelectPages'
import { GuideLeft, GuideRight } from './GuidePages'
import { LiBaiLeft, LiBaiRight } from './LiBaiPages'
import { MapLeft, MapRight } from './MapPages'
import { AchieveLeft, AchieveRight } from './AchievePages'
import LiBaiSpace from '../achievement/LiBaiSpace';

/**
 * 书本式应用入口
 * 所有功能都在书的左右两页内完成，通过翻页切换
 */
export default function BookApp() {
  const guideDone = localStorage.getItem('poetry_guide_done') === '1'

  const pages = {
    guide: { left: <GuideLeft />, right: <GuideRight /> },
    hub: { left: <HubLeft />, right: <HubRight /> },
    achieve: { left: <AchieveLeft />, right: <AchieveRight /> },
    select: { left: <SelectLeft />, right: <SelectRight /> },
    libai: { left: <LiBaiLeft />, right: <LiBaiRight /> },
    map: { left: <MapLeft />, right: <MapRight /> },
    libaiSpace: { left: <LiBaiSpace />, right: <LiBaiSpace /> },
  };

  return (
    <BookShell
      initialPage={guideDone ? 'hub' : 'guide'}
      pages={pages}
    />
  )
}
