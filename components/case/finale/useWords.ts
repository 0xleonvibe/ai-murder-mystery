'use client';

import { useEffect } from 'react';

import { loadFont } from '@/lib/client/fonts';

/** What the three screens write of themselves. The words of the case come with the view, which has its own loaded. */
const LETTERS = '是怎么做到的为什要这甲乙丙丁你张底稿填好了和大家对一以上所述句属实侦探结案呈文字第号现已查明贴照片还没指认空着落印按住就送去不能再改经下手法动机凶谁由正在回房主条共灯灭最后次会有两三二四五六拍先抽卡全部证物词论里答暂停接放重位看合卷末页跳过翻开慢中快评分总漏掉件都真相来决定场或者此收个子级记作想线索高局给朋友从头起首换用时小钟拆穿谎话悬而未助提问留纪念画出随可存进册发面继续断连设置之醒当质人零七八九十错驳别等纸';

/** Fetches the letters of all three before the first of them is needed, so that none changes shape in front of the player. */
export function useWords(): void {
  useEffect(() => void loadFont(LETTERS), []);
}
