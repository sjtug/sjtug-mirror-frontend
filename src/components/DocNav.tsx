import { For, Show, createMemo, createSignal } from "solid-js";
import imgMirrorz from "@/assets/mirrorz.svg";
import { SearchIcon } from "@/components/icons";
import type { Article } from "@/types";

import "@/styles/doc-nav.css";

interface DocNavProps {
  articles: Article[];
  currentRepo: string;
  mode?: "desktop" | "mobile";
}

const DocNav = (props: DocNavProps) => {
  const mode = () => props.mode ?? "desktop";
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal(props.currentRepo === "");

  const filteredArticles = createMemo(() => {
    const keyword = query().trim().toLowerCase();
    if (!keyword) {
      return props.articles;
    }
    return props.articles.filter((article) =>
      article.name.toLowerCase().includes(keyword),
    );
  });

  const navBody = (
    <div class="docs-nav">
      <div class="docs-search-wrapper">
        <span class="docs-search-icon" aria-hidden="true">
          <SearchIcon />
        </span>
        <input
          class="docs-search-input"
          type="search"
          placeholder="搜索帮助文档"
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
            }
          }}
          aria-label="搜索帮助文档"
        />
      </div>
      <Show
        when={filteredArticles().length > 0}
        fallback={<p class="docs-nav-empty">无匹配文档</p>}
      >
        <ul class="docs-nav-list">
          <For each={filteredArticles()}>
            {(article) => (
              <li>
                <a
                  href={article.href}
                  class="docs-link"
                  classList={{
                    active: !article.external && article.name === props.currentRepo,
                    external: Boolean(article.external),
                  }}
                  target={article.external ? "_blank" : undefined}
                  rel={article.external ? "noreferrer" : undefined}
                  onClick={() => {
                    if (mode() === "mobile") {
                      setOpen(false);
                    }
                  }}
                >
                  <span class="docs-link-name">{article.name}</span>
                  <Show when={article.external}>
                    <img
                      class="docs-mirrorz-icon"
                      src={imgMirrorz.src}
                      width="16"
                      height="16"
                      alt="MirrorZ"
                      loading="lazy"
                    />
                  </Show>
                </a>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );

  return (
    <>
      <Show when={mode() === "desktop"}>{navBody}</Show>
      <Show when={mode() === "mobile"}>
        <button class="docs-mobile-toggle" type="button" onClick={() => setOpen((prev) => !prev)}>
          文档导航 {open() ? "▲" : "▼"}
        </button>
        <Show when={open()}>
          <div class="docs-mobile-panel">{navBody}</div>
        </Show>
      </Show>
    </>
  );
};

export default DocNav;
