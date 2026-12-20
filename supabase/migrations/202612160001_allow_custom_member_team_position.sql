-- Allow the existing member admin form to save custom team names and positions.
-- Based on the supplied read-only schema audit, the production members table
-- has a members_position_check constraint and no team-name check constraint.
begin;

alter table public.members
  drop constraint if exists members_team_name_check,
  drop constraint if exists members_position_check;

alter table public.members
  add constraint members_team_name_not_blank
    check (length(btrim(team_name)) > 0),
  add constraint members_position_not_blank
    check (length(btrim(position)) > 0);

commit;
