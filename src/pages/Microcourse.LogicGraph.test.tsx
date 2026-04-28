import React from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LogicGraph, type GraphJson } from './Microcourse'

describe('LogicGraph', () => {
  it('renders without crashing', () => {
    const graph: GraphJson = {
      nodes: [
        { id: 'a', label: '核心概念', level: 0 },
        { id: 'b', label: '子概念', level: 1 },
      ],
      edges: [{ from: 'a', to: 'b', rel: '包含' }],
      summary: '测试摘要',
    }
    render(<LogicGraph graph={graph} />)
    expect(screen.getByText('知识逻辑图')).toBeTruthy()
    expect(screen.getByText('测试摘要')).toBeTruthy()
  })
})

