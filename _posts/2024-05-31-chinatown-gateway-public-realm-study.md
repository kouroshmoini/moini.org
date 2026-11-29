---
title: "Chinatown Gateway: A Community Corridor"
date: "2024-05-31"
project_period: "September 2023 – May 2024"
permalink: /projects/chinatown-gateway/
subtitle: "A public realm strategy for the eastern stretch of Rue de la Gauchetière in Montréal’s Chinatown."
seo_description: "A Concordia University team capstone examining pedestrian access, streetscape design, public art, and a proposed night market in Montréal’s Chinatown."
hero_image: /assets/uploads/chinatown-gateway/food-truck-plaza.jpg
hero_alt: "A red walkway leads between food trucks, benches, and picnic tables beneath string lights."
hero_caption: "A food-truck plaza illustrates the proposal for a night market and shared seating."
stylesheet: /assets/css/chinatown.css
kind: "Planning capstone"
card_title: "Chinatown Gateway"
card_image: /assets/uploads/chinatown-gateway/food-truck-plaza.jpg
context: "A year-long team capstone at Concordia University."
facts:
  - {label: Location, value: "Montréal, Québec"}
  - {label: Study area, value: "Eastern Rue de la Gauchetière"}
  - {label: Course, value: "URBS 333 · Team capstone"}
  - {label: Deliverables, value: "Site analysis, recommendations, presentation"}
skills: ["Site analysis", "Accessibility audits", "Community interviews", "ArcGIS Online", "Research synthesis", "Public realm planning"]
sections:
  - {id: background-and-objective, title: Background & objective}
  - {id: methodology, title: Research methods}
  - {id: corridor-strategy, title: Corridor strategy}
  - {id: site-interventions, title: Site interventions}
  - {id: implementation, title: Implementation considerations}
---


## Background and objective

Our URBS 333 team studied the eastern stretch of Rue de la Gauchetière. We wanted to make it easier for someone walking east from Boulevard Saint-Laurent to follow the street through Chinatown and find places to stop along the way.

## Methodology

My part of the team project included observing land uses, auditing pedestrian access, interviewing stakeholders, and organizing the findings in ArcGIS Online. The team’s community-themes graphic groups its priorities around culture, family, connection, safety, and commerce. Those priorities show up in specific design choices, including space for outdoor games, bollards at the crossing, and a place for vendors. [Team’s community-themes graphic]({{ '/assets/uploads/chinatown-gateway/community-themes.jpg' | relative_url }})

## Corridor strategy

On the team’s plan, **The Line** is a continuous pavement marking. It turns into side passages and links four interventions along Rue de la Gauchetière. The plan also marks sites for a community centre and library, a garden, and a night market. [Team’s original concept plan]({{ '/assets/uploads/chinatown-gateway/concept-plan.jpg' | relative_url }})

{% include project-map.html %}

## Site interventions

<ol class="intervention-summary">
{% for point in site.data.project_interactions.chinatown %}
  <li id="{{ point.id }}"><strong>{{ point.title | escape }}.</strong> {{ point.detail | escape }}</li>
{% endfor %}
</ol>

## Implementation

The team pictured a night market in the parking area behind the Montreal Chinese Hospital. The drawing places vendors and seating beside the painted route. A temporary pilot would let us observe how people move through that space when others stop to sit or buy food.

{% include chinatown-pilot.html %}
