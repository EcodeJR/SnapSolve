const { test } = require("node:test");
const assert = require("node:assert/strict");
const { databaseName } = require("../db/mongodb");
test("explicit backend database takes precedence over the URI database", () => {
  assert.equal(
    databaseName({
      MONGODB_DB: "configured",
      MONGODB_URI: "mongodb://localhost:27017/uri_database",
    }),
    "configured",
  );
});
test("database selection respects standard, SRV, multi-host and encoded URI names", () => {
  for (const uri of [
    "mongodb://localhost:27017/study",
    "mongodb+srv://user:encoded%2Fpassword@cluster.example/study?retryWrites=true",
    "mongodb://host1:27017,host2:27017/study?replicaSet=rs",
  ])
    assert.equal(databaseName({ MONGODB_URI: uri }), "study");
  assert.equal(
    databaseName({ MONGODB_URI: "mongodb://localhost/study%2Dpilot" }),
    "study-pilot",
  );
});
test("URIs without a database preserve the existing Snapsolve default", () => {
  for (const uri of [
    "mongodb://localhost:27017",
    "mongodb://localhost:27017/",
    "mongodb+srv://cluster.example/?retryWrites=true",
    "mongodb://localhost?appName=example/path",
  ])
    assert.equal(databaseName({ MONGODB_URI: uri }), "Snapsolve");
});
