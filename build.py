#!/usr/bin/env python3
"""
Static site generator for Finance Tools.
Renders Jinja2 templates to static HTML files. Any failure exits non-zero, so a
broken build is never deployed.
"""

import json
import logging
import os
import shutil
from pathlib import Path
from typing import NamedTuple

from dotenv import load_dotenv
from jinja2 import Environment, FileSystemLoader, StrictUndefined

PROJECT_ROOT = Path(__file__).parent
TEMPLATES_DIR = PROJECT_ROOT / "templates"
STATIC_DIR = PROJECT_ROOT / "static"
DIST_DIR = PROJECT_ROOT / "dist"
DATA_DIR = STATIC_DIR / "data"

logger = logging.getLogger("build")


class Page(NamedTuple):
    """One calculator. Drives rendering, the sidebar, the home page and the sitemap."""

    slug: str
    name: str
    section: str
    icon: str
    description: str

    @property
    def url(self) -> str:
        return f"/{self.slug}.html"


PAGES = [
    Page(
        "loan-calculator",
        "Loan Repayment",
        "Loans",
        "bi-cash-coin",
        "Repayments, total interest and the effect of extra payments on a "
        "principal and interest loan.",
    ),
    Page(
        "borrowing-capacity",
        "Borrowing Capacity",
        "Loans",
        "bi-bank",
        "How much a given repayment could borrow over different loan terms.",
    ),
    Page(
        "refinance",
        "Refinance",
        "Loans",
        "bi-arrow-repeat",
        "Compare your current loan with a refinanced loan.",
    ),
    Page(
        "buy-vs-rent",
        "Buy vs Rent",
        "Loans",
        "bi-house-door",
        "Compare buying with renting and investing over your chosen loan term.",
    ),
    Page(
        "sell-and-buy",
        "Sell and Buy",
        "Loans",
        "bi-arrow-left-right",
        "Sale proceeds, stamp duty and the new loan when you change homes.",
    ),
    Page(
        "repay-earlier",
        "Repay Earlier",
        "Loans",
        "bi-fast-forward",
        "See what extra repayments save, or what it takes to finish by a target.",
    ),
    Page(
        "take-home",
        "Take Home Pay",
        "Salary",
        "bi-currency-dollar",
        "Pay after income tax, Medicare levy and salary sacrifice.",
    ),
    Page(
        "simple-investment",
        "Simple Investment",
        "Investment",
        "bi-piggy-bank",
        "How regular monthly savings grow with compound returns.",
    ),
    Page(
        "investment-options",
        "Investment Options",
        "Investment",
        "bi-graph-up-arrow",
        "Compare projected savings account, ETF and super outcomes.",
    ),
]


def load_json(name: str) -> dict:
    """Load one file from static/data/ for injection into templates."""
    with open(DATA_DIR / name, encoding="utf-8") as handle:
        return json.load(handle)


def build() -> None:
    """Render every page into a fresh dist/ directory."""
    site_url = os.getenv("SITE_URL", "https://finance.massyn.net").rstrip("/")

    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir()
    shutil.copytree(STATIC_DIR, DIST_DIR / "static")

    env = Environment(
        loader=FileSystemLoader(TEMPLATES_DIR),
        autoescape=True,
        trim_blocks=True,
        lstrip_blocks=True,
        undefined=StrictUndefined,
    )
    env.globals.update(
        pages=PAGES,
        site_url=site_url,
        tax_data=load_json("tax.json"),
        stamp_duty=load_json("stamp-duty.json"),
    )

    def render(template: str, output: str, **context: object) -> None:
        html = env.get_template(f"pages/{template}").render(**context)
        (DIST_DIR / output).write_text(html, encoding="utf-8")
        logger.info("Rendered %s", output)

    render("home.html", "index.html", page=None, path="/")
    render("404.html", "404.html", page=None, path="/404.html")
    for page in PAGES:
        render(f"{page.slug}.html", f"{page.slug}.html", page=page, path=page.url)

    urls = ["/"] + [page.url for page in PAGES]
    entries = "".join(f"  <url><loc>{site_url}{url}</loc></url>\n" for url in urls)
    (DIST_DIR / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{entries}</urlset>\n",
        encoding="utf-8",
    )
    (DIST_DIR / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nSitemap: {site_url}/sitemap.xml\n", encoding="utf-8"
    )
    logger.info("Build complete: %s", DIST_DIR)


if __name__ == "__main__":
    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    build()
