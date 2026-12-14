import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { listJobCategoriesApi, type JobCategory } from '../../../../apis/job'
import { ROUTE } from '../../../../constants/route.constant'

const categoryAppearance: Record<string, { icon: string; tone: string }> = {
  '2512': { icon: 'bi-code-slash', tone: 'blue' },
  '2411': { icon: 'bi-calculator', tone: 'green' },
  '2431': { icon: 'bi-megaphone', tone: 'purple' },
  '2421': { icon: 'bi-graph-up-arrow', tone: 'orange' },
  '4222': { icon: 'bi-headset', tone: 'cyan' },
}

export function JobCategories() {
  const [categories, setCategories] = useState<JobCategory[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let current = true

    listJobCategoriesApi()
      .then(({ data }) => {
        if (current) setCategories(data.categories)
      })
      .catch(() => {
        if (current) setError(true)
      })

    return () => {
      current = false
    }
  }, [])

  return (
    <section
      id="categories"
      className="section-block categories-section"
      aria-labelledby="categories-title"
    >
      <div className="container">
        <div className="section-heading section-heading--row">
          <div>
            <h2 id="categories-title">Danh mục ngành nghề</h2>
            <p>Chọn ngành nghề để xem tin tuyển dụng tương ứng.</p>
          </div>
          <Link className="section-link" to={ROUTE.JOBS}>
            Xem tất cả việc làm <i className="bi bi-arrow-right" />
          </Link>
        </div>
        {error && <p role="alert">Không thể tải danh mục ngành nghề.</p>}
        {!error && categories === null && <p role="status">Đang tải ngành nghề…</p>}
        {categories?.length === 0 && <p>Chưa có ngành nghề đang hoạt động.</p>}
        {categories && categories.length > 0 && (
          <div className="category-grid">
            {categories.map(({ code, name }) => {
              const { icon, tone } = categoryAppearance[code] ?? {
                icon: 'bi-briefcase',
                tone: 'blue',
              }

              return (
                <Link
                  className="category-card"
                  to={`${ROUTE.JOBS}?category=${encodeURIComponent(code)}`}
                  key={code}
                >
                  <span className={`category-icon category-icon--${tone}`}>
                    <i className={`bi ${icon}`} aria-hidden="true" />
                  </span>
                  <span className="category-copy">
                    <strong>{name}</strong>
                    <small>Mã ngành {code}</small>
                  </span>
                  <i className="bi bi-arrow-up-right category-arrow" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
