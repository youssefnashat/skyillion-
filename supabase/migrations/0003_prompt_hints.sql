-- A short hint shown under a prompt (e.g. what a SkyBlock mob type means). Run after 0002.
alter table prompts add column if not exists hint text;
