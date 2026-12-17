import AuthorCard from "./AuthorCard.tsx"
import "./NotebookCard.css"
import Link from "./Link.tsx"
import BoringAvatar from "boring-avatars"
import { ArrowRight } from "iconoir-react"
import { DateTime } from "luxon"
import type { Notebook } from "../types"
import { NotebookLevelColors } from "../constants.ts"
import { marked } from "marked"

// boring-avatars is CJS: depending on the bundler the default import may be the module namespace
const Avatar = ((BoringAvatar as unknown as { default?: typeof BoringAvatar })
  .default ?? BoringAvatar) as typeof BoringAvatar

// const AvatarVariants = ["marble", "beam", "pixel", "sunset", "ring", "bauhaus"]
const NotebookCard: React.FC<{
  notebook: Notebook
  children?: React.ReactNode
  className?: string
}> = ({ notebook, children, className = "" }) => {
  const accessTime = notebook.date ?? new Date()
  const accessDateTime = DateTime.fromJSDate(accessTime)
  console.debug(
    "[NotebookCard] - accessDateTime:",
    accessDateTime.toISO(),
    "\n - title:",
    notebook?.title,
    "\n - langModel:",
    notebook.langModel,
  )

  const authors = notebook.authors ?? []
  const method: string = notebook.levels.method
  const coding: string = notebook.levels.coding

  return (
    <div className={`NotebookCard shadow-sm ${className}`}>
      <div className="px-3 py-2 d-flex align-items-center">
        <div className="Avatar position-relative">
          <Avatar
            size={40}
            name={notebook.id}
            variant="marble"
            square={false}
            colors={
              NotebookLevelColors[method]?.concat(
                NotebookLevelColors[coding],
              ) ?? []
            }
          />
        </div>
        <div className="mx-3">
          <a
            target="_blank"
            className="small cursor-pointer"
            href={notebook?.googleColabUrl}
          >
            <img
              src="https://img.shields.io/badge/Open_in_Colab-fafafa?logo=googlecolab"
              alt="Open In Colab"
            />
          </a>
          <Link to={notebook.href}>
            <h3
              className="m-0 py-1"
              dangerouslySetInnerHTML={{
                __html: marked.parseInline(notebook?.title ?? "", {}),
              }}
            ></h3>
          </Link>
          {/* <div className="small"> {accessDateTime.toFormat("yyyy LLL dd")}</div> */}
          {authors.length > 0 && (
            <ol className="NotebookCard__authors small list-unstyled d-flex flex-wrap mb-2">
              <li>by&nbsp;</li>
              {authors.map((author, i) => (
                <li className="inline-block" key={author.name}>
                  {" "}
                  <AuthorCard author={author} />
                  {i < authors.length - 1 ? "," : ""}
                </li>
              ))}
            </ol>
          )}
          {children}
        </div>
        <Link to={notebook.href} className="ms-auto link-button">
          <ArrowRight strokeWidth={2} />
        </Link>
      </div>
    </div>
  )
}
export default NotebookCard
