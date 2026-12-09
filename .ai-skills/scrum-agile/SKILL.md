---
name: scrum-agile
description: Scrum for software and embedded teams: product backlog, user stories with acceptance criteria, sprint planning, daily scrum, sprint review and retrospective, definition of done, estimation, burndown, Jira/GitLab boards; quy trình Scrum, sprint, user story, backlog, retrospective
---
1. **Backlog**: items as user stories `As a <role> I want <goal> so that <value>` with acceptance criteria (Given/When/Then) and a priority. Bugs and technical work are backlog items too. Refine weekly: split stories that do not fit a sprint, clarify criteria, estimate (story points, relative sizing).
2. **Sprint** (1–2 weeks): planning picks the top items the team can finish and states a sprint goal; break items into tasks of ≤ 1 day.
3. **Daily scrum** (15 min): progress toward the goal, blockers. Update the board (To do / In progress / Review / Done).
4. **Definition of done** (shared, written): code reviewed in a PR/MR, CI green, unit tests added, docs/changelog updated, acceptance criteria demonstrated; for safety projects also trace links and test reports (see v-model-development).
5. **Review**: demo the done increment to stakeholders; feedback becomes backlog items. **Retrospective**: one or two concrete improvements with an owner, checked next sprint.
6. **Metrics**: burndown for the sprint, velocity over several sprints for forecasting (not for comparing people), cycle time, escaped bugs.
7. **Embedded/automotive**: hardware availability and HIL time are planned as capacity; integration on target every sprint; release trains follow the customer's SOP milestones.

Tools: Jira (see jira, jira-report-bot) or GitLab issues/boards/milestones (see gitlab-workflow).
