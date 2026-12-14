import type { MatchCriterion } from '../../apis/ai'

export default function CriteriaColumn({
  title,
  icon,
  items,
  tone,
  hint,
}: {
  title: string
  icon: string
  items: MatchCriterion[]
  tone: 'met' | 'partial' | 'missing'
  hint: string
}) {
  return (
    <section className={`ai-criteria is-${tone}`}>
      <header>
        <span>
          <i className={`bi ${icon}`} aria-hidden="true" />
        </span>
        <div>
          <h3>{title}</h3>
          <p>{hint}</p>
        </div>
        <em>{items.length}</em>
      </header>
      <div>
        {items.length ? (
          items.map((item, index) => (
            <article key={`${item.criterion}-${index}`}>
              <strong>{item.criterion}</strong>
              <div className="ai-criteria__evidence">
                <small>
                  {tone === 'missing' ? 'Kết quả đối chiếu' : 'Trích từ CV ứng viên'}
                </small>
                {tone === 'missing' ? (
                  <p>{item.evidence}</p>
                ) : (
                  <blockquote>{item.evidence}</blockquote>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="ai-criteria__empty">
            <i className="bi bi-dash-circle" aria-hidden="true" /> Không có tiêu chí
            trong nhóm này
          </div>
        )}
      </div>
    </section>
  )
}
