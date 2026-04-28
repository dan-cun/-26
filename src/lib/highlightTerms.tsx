import React from 'react'

export type HighlightTerm = {
  id: string
  term_text: string
  confidence?: number
  explanation?: string
}

function highlightInline(
  text: string,
  terms: HighlightTerm[],
  onEnter: (t: HighlightTerm) => void,
  onLeave: () => void,
  keyPrefix: string,
): React.ReactNode[] {
  let elements: React.ReactNode[] = [text]

  terms.forEach((term) => {
    let occurrence = 0
    const newElements: React.ReactNode[] = []
    elements.forEach((el) => {
      if (typeof el !== 'string') {
        newElements.push(el)
        return
      }
      const parts = el.split(term.term_text)
      parts.forEach((part, i) => {
        newElements.push(part)
        if (i < parts.length - 1) {
          const key = `${keyPrefix}-${term.id}-${occurrence++}`
          newElements.push(
            <span
              key={key}
              className="relative inline-block cursor-help font-medium group"
              onMouseEnter={() => onEnter(term)}
              onMouseLeave={onLeave}
            >
              <span className="bg-[#FFD54F]/40 px-0.5 rounded-sm group-hover:bg-[#FFD54F]/60 transition-colors">
                {term.term_text}
              </span>
              <span className="absolute bottom-0 left-0 h-0.5 bg-[#FFD54F] w-0 group-hover:w-full transition-[width] duration-200" />
            </span>,
          )
        }
      })
    })
    elements = newElements
  })

  return elements
}

export function highlightTerms(params: {
  text: string
  terms: HighlightTerm[]
  onEnter: (t: HighlightTerm) => void
  onLeave: () => void
}) {
  const paragraphs = params.text.split(/\n{2,}/)

  return paragraphs.map((para, pIdx) => {
    const trimmed = para.trim()
    if (!trimmed) return null

    const lines = trimmed.split('\n')
    const isHeading = lines.length === 1 && trimmed.length <= 40 && !/[。，、；：！？]/.test(trimmed)

    if (isHeading) {
      return (
        <h2 key={`p-${pIdx}`} className="text-xl font-bold text-gray-900 mt-8 mb-3">
          {highlightInline(trimmed, params.terms, params.onEnter, params.onLeave, `p${pIdx}`)}
        </h2>
      )
    }

    return (
      <p key={`p-${pIdx}`} className="mb-4 leading-relaxed">
        {lines.map((line, lIdx) => (
          <React.Fragment key={`p${pIdx}-l${lIdx}`}>
            {lIdx > 0 && <br />}
            {highlightInline(line, params.terms, params.onEnter, params.onLeave, `p${pIdx}l${lIdx}`)}
          </React.Fragment>
        ))}
      </p>
    )
  })
}

