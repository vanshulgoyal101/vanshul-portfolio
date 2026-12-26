// Readable fallback HTML placed inside #root of every prerendered page. It is
// built from the same data modules the React components render, so crawlers
// and visitors without JavaScript read the page's real content. React's
// createRoot replaces it when the application starts.
import { AUTHOR_NAME, SOCIAL_PROFILES } from '../../src/constants/siteConfig.js';
import { PROFILE, HIGHLIGHTS, SKILL_GROUPS } from '../../src/constants/profile.js';
import { FEATURED_PROJECTS, PROJECT_DIRECTORY, CASE_STUDY_FIELDS } from '../../src/constants/projects.js';
import { EXPERIENCE, EARLIER_EXPERIENCE } from '../../src/constants/experience.js';
import { BOOKS, ESSAYS } from '../../src/constants/books.js';
import { BLOG_CONTENT, BLOG_INDEX_DESCRIPTION } from '../../src/constants/blogConstants.js';
import { PROJECT_PAGES } from '../../src/constants/projectStories.js';
import { HOME_PATH, BLOG_PATH, READING_LIST_PATH, postPath, projectPath, homeSectionPath } from '../../src/constants/routes.js';
import { escapeXml, escapeText } from './seo.mjs';
import { renderMarkdown } from './markdown.mjs';
import { articleHeadings, MIN_TOC_HEADINGS } from '../../src/utils/articleHeadings.js';
import { postDate } from '../../src/utils/seoValues.js';

const link = (href, label) => `<a href="${escapeXml(href)}">${escapeText(label)}</a>`;
const paragraph = text => `<p>${escapeText(text)}</p>`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;

const postLinks = posts => list(posts.map(post => `${link(postPath(post.slug), post.title)}${paragraph(post.summary || '')}`));

const tableOfContents = markdown => {
  const headings = articleHeadings(markdown);
  if (headings.length < MIN_TOC_HEADINGS) return '';
  const items = headings.map(heading => `<li>${link(`#${heading.id}`, heading.text)}</li>`).join('');
  return `<nav aria-label="Table of contents"><p>Contents</p><ol>${items}</ol></nav>`;
};

const socialLinks = () => list(SOCIAL_PROFILES.map(profile => link(profile.url, profile.label)));

const caseStudyList = project => `<dl>${CASE_STUDY_FIELDS
  .map(([field, label]) => `<dt>${escapeText(label)}</dt><dd>${escapeText(project.caseStudy[field])}</dd>`)
  .join('')}</dl>`;

const featuredProject = project => `<article><h3>${escapeText(project.title)}</h3>${paragraph(project.role)}${paragraph(project.description)}`
  + `${caseStudyList(project)}${list(project.stats.map(stat => escapeText(stat.text)))}`
  + `<p>${link(projectPath(project.id), 'Read the full story')} · ${link(project.link, `Visit ${project.title}`)}</p></article>`;

// A featured project's full story, mirroring src/pages/ProjectPage.jsx.
const projectContent = page => {
  const { story } = page;
  const facts = [...page.stats.map(stat => stat.text), ...story.facts];
  const sections = story.sections
    .map(section => `<section><h2>${escapeText(section.heading)}</h2>${section.paragraphs.map(paragraph).join('')}</section>`)
    .join('');
  const links = [
    link(page.link, story.linkLabel),
    story.repo && link(story.repo, 'Source code'),
  ].filter(Boolean).join(' · ');
  const others = PROJECT_PAGES.filter(other => other.id !== page.id);
  return `<article><p>${escapeText(page.role)}</p><h1>${escapeText(page.title)}</h1>${paragraph(story.summary)}`
    + `<img src="${escapeXml(page.image)}" alt="${escapeXml(page.title)}">`
    + `<section><h2>Key facts</h2>${list(facts.map(escapeText))}</section>`
    + `<section><h2>In short</h2>${caseStudyList(page)}</section>`
    + sections
    + `<p>${links}</p></article>`
    + `<nav aria-label="More projects"><h2>More projects</h2>${list(others.map(other => link(other.path, other.title)))}`
    + `<p>${link(homeSectionPath('projects'), 'All projects')}</p></nav>`;
};

const directoryItem = item => {
  const links = [
    item.live && link(item.live, `Visit ${item.title}`),
    item.repo && link(item.repo, `${item.title} source code`),
  ].filter(Boolean).join(' ');
  return `<strong>${escapeText(item.title)}</strong>${paragraph(item.desc)}<p>${links}</p>`;
};

const projectsSection = () => `<section id="projects"><h2>Featured Projects</h2>`
  + FEATURED_PROJECTS.map(featuredProject).join('')
  + `<h3>More things I&#39;ve built</h3>`
  + PROJECT_DIRECTORY.map(group => `<h4>${escapeText(group.category)}</h4>${list(group.items.map(directoryItem))}`).join('')
  + `</section>`;

const aboutSection = () => {
  const { education, employer } = PROFILE;
  const [currentRole] = EXPERIENCE;
  return `<section id="about"><h2>About Me</h2>`
    + paragraph(`I'm ${AUTHOR_NAME}. I studied ${education.field} at ${education.school}, with a minor in ${education.minor}.`)
    + paragraph(`I'm an ${PROFILE.role} at ${employer.name} in the ${currentRole.department} department. In my own time I build and ship my own products.`)
    + list(HIGHLIGHTS.map(item => `${escapeText(item.value)} — ${escapeText(item.label)}`))
    + `<h3>Technical Skills</h3>`
    + list(SKILL_GROUPS.map(group => `${escapeText(group.category)}: ${escapeText(group.skills.join(', '))}`))
    + `</section>`;
};

const workSection = () => `<section id="work"><h2>Work Experience</h2>`
  + EXPERIENCE.map(job => `<article><h3>${escapeText(job.title)}</h3>`
    + paragraph(`${job.company} • ${job.department}`)
    + paragraph(`${job.duration} · ${job.location}`)
    + paragraph(job.description)
    + paragraph(job.tech.join(', '))
    + `<p>${link(job.link, `${job.company} website`)}</p></article>`).join('')
  + `<h3>Earlier</h3>`
  + list(EARLIER_EXPERIENCE.map(role => `<strong>${escapeText(role.title)}</strong> · ${escapeText(role.company)} · ${escapeText(role.duration)}${paragraph(role.summary)}`))
  + `</section>`;

const homeContent = posts => `<h1>${escapeText(AUTHOR_NAME)}</h1>`
  + paragraph(PROFILE.headline)
  + paragraph(`${PROFILE.role} at ${PROFILE.employer.name}`)
  + paragraph(PROFILE.summary)
  + socialLinks()
  + projectsSection()
  + aboutSection()
  + workSection()
  + `<section id="blog"><h2>${escapeText(BLOG_CONTENT.sectionTitle)}</h2>${postLinks(posts)}`
  + `<p>${link(BLOG_PATH, 'All posts')} · ${link(READING_LIST_PATH, 'From My Shelf')}</p></section>`
  + `<section id="contact"><h2>Get In Touch</h2>${socialLinks()}</section>`;

export const prerenderContent = ({ post, project, posts = [], page = 'home' } = {}) => {
  const navigation = `<nav aria-label="Main navigation">${link(HOME_PATH, 'Home')} ${link(BLOG_PATH, 'Writings')} ${link(READING_LIST_PATH, 'Reading List')}</nav>`;
  let content;
  if (post) {
    const markdown = renderMarkdown(post.body);
    const updated = post.updated && postDate(post.updated) !== postDate(post.date);
    const dates = postDate(post.date) ? `<p>Published <time datetime="${postDate(post.date)}">${escapeText(post.date)}</time>`
      + (updated ? ` · Updated <time datetime="${postDate(post.updated)}">${escapeText(post.updated)}</time>` : '') + '</p>' : '';
    content = `<article><h1>${escapeText(post.title)}</h1><p>By ${escapeText(AUTHOR_NAME)}</p>${dates}${tableOfContents(post.body)}${markdown}</article><nav aria-label="More writings"><h2>More writings</h2>${postLinks(posts.filter(item => item.slug !== post.slug))}</nav>`;
  } else if (project) {
    content = projectContent(project);
  } else if (page === 'blog') {
    content = `<h1>Writings</h1>${paragraph(BLOG_INDEX_DESCRIPTION)}${postLinks(posts)}`;
  } else if (page === 'reading-list') {
    const shelf = items => `<ul>${items.map(item => `<li><h3>${item.url ? link(item.url, item.title) : escapeText(item.title)}</h3>${paragraph(item.author)}${paragraph(item.note)}</li>`).join('')}</ul>`;
    content = `<h1>From My Shelf</h1><section id="books"><h2>Books</h2>${shelf(BOOKS)}</section><section id="essays"><h2>Essays</h2>${shelf(ESSAYS)}</section>`;
  } else {
    content = homeContent(posts);
  }
  // #root has no padding, so a top margin here would collapse through it and
  // push the whole app down 2rem until React replaced this fallback.
  return `<div data-prerender><style>[data-prerender]{max-width:70ch;margin:0 auto;padding:2rem 1.25rem;font-family:'Inter','Inter Fallback','Inter Fallback Roboto',sans-serif;line-height:1.7;color:#1e293b}[data-prerender] :is(p,ul,ol,dl,pre,blockquote,h1,h2,h3){margin-bottom:1rem}[data-prerender] :is(ul,ol){padding-left:1.75rem}[data-prerender] nav a{display:inline-block;margin-right:1rem;min-height:44px}[data-prerender] h1{font-family:'Space Grotesk','Space Grotesk Fallback','Space Grotesk Fallback Roboto',sans-serif;line-height:1.2}[data-prerender] img{max-width:100%;height:auto}[data-prerender] pre{overflow:auto}[data-prerender] a{color:#1d4ed8;overflow-wrap:anywhere}</style>${navigation}<main>${content}</main></div>`;
};
