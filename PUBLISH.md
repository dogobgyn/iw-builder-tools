# Publishing your copy

This local repository contains the history of [IW-Builder](https://github.com/IW-Builder/IW-Builder.github.io) plus the run tools. The MIT license and upstream credits are preserved. Keep upstream for pulling changes. The original kit ZIP and manifest describe the upstream distribution.

For GitHub to recognize a fork, use Fork on the upstream repository under your own account. Prefer a repository name such as iw-builder-tools so it can use a project site. If you want an independent repository instead, create an empty repo. Replace OWNER and REPO below. Run from this checkout.

    git remote add origin https://github.com/OWNER/REPO.git
    git fetch origin
    git push -u origin main

If main has advanced on GitHub, merge origin/main locally and review before pushing. Avoid force pushes. For later upstream updates use git fetch upstream followed by git merge upstream/main and review installer changes.

For a web installer, enable GitHub Pages from main at the repository root. Open the published site and follow Run tools. The new index uses relative links for project sites. Existing upstream documentation may point at the original website. Review inherited Actions workflows before enabling them. Keep all gameplay exports and credentials outside the repo.
