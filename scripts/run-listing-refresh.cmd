@echo off
cd /d C:\Users\yagna\.openclaw\workspace\localplay
if not exist .run mkdir .run
call npm.cmd run refresh:listings >> .run\listing-refresh.log 2>&1
rem Location enrichment must still run when an upstream catalogue times out.
call npm.cmd run enrich:locations >> .run\listing-refresh.log 2>&1
rem Every stored or newly discovered organization is independently deep-reviewed.
call npm.cmd run enrich:providers >> .run\listing-refresh.log 2>&1
