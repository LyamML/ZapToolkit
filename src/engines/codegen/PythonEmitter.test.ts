import { describe, expect, it } from 'vitest';

import { PYTHON_DEFAULTS, PythonEmitter, type PythonOptions } from './PythonEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import type { Field, TypeModel } from './TypeModel';

const EXAMPLE = `{
  "project": "Zap",
  "releasedOn": "2026-12-05",
  "author": { "name": "LyamML" },
  "tools": [{ "id": "a" }, { "id": "b", "aliases": ["c"] }]
}`;

function emit(json: string, options: Partial<PythonOptions> = {}): string {
  const emitter = new PythonEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  const files = emitter.emitFiles(model, { ...PYTHON_DEFAULTS, ...options });
  expect(files.map((file) => file.name)).toEqual(['root.py']);
  return files[0]?.content ?? '';
}

describe('PythonEmitter', () => {
  it('names its language and uses Pydantic by default', () => {
    const emitter = new PythonEmitter();
    expect(emitter.language).toBe('python');
    expect(emitter.defaults).toEqual({ style: 'pydantic', version: '3.10' });
    expect(emitter.naming().reserved.has('BaseModel')).toBe(true);
  });

  it('writes Pydantic models, children first, with aliases', () => {
    expect(emit(EXAMPLE)).toBe(`from datetime import date

from pydantic import BaseModel, Field


class Author(BaseModel):
    name: str


class Tool(BaseModel):
    id: str
    aliases: list[str] | None = None


class Root(BaseModel):
    project: str
    released_on: date = Field(alias="releasedOn")
    author: Author
    tools: list[Tool]
`);
  });

  it('writes Python 3.9 annotations', () => {
    expect(emit('{"a": [1], "b": {"1": "x"}, "c": null, "dName": [1, null]}', { version: '3.9' }))
      .toBe(`from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class Root(BaseModel):
    a: List[int]
    b: Dict[str, str]
    c: Any = None  # No value in the sample to tell this type from.
    d_name: List[Optional[int]] = Field(alias="dName")
`);
  });

  it('writes dataclasses with the defaults last', () => {
    expect(emit('[{"a": 1, "firstName": "x", "z": 0.5}, {"a": 2}]', { style: 'dataclass' }))
      .toBe(`from dataclasses import dataclass, field


@dataclass
class RootItem:
    a: int
    first_name: str | None = field(default=None, metadata={"json": "firstName"})
    z: float | None = None


Root = list[RootItem]
`);
    expect(emit('{"firstName": "x", "on": true}', { style: 'dataclass' })).toContain(
      '    first_name: str = field(metadata={"json": "firstName"})\n    on: bool\n',
    );
  });

  it('writes TypedDicts with the JSON keys', () => {
    expect(
      emit('[{"id": 1, "at": "2026-12-05T10:00:00Z"}, {"id": 2, "note": null}]', {
        style: 'typeddict',
      }),
    ).toBe(`from typing import Any, TypedDict

from typing_extensions import NotRequired


class RootItem(TypedDict):
    id: int
    at: NotRequired[str]
    note: NotRequired[Any]  # No value in the sample to tell this type from.


Root = list[RootItem]
`);
    expect(emit('{"first-name": "x", "class": [1, "a"], "ok": null}', { style: 'typeddict' }))
      .toBe(`from typing import Any, TypedDict


Root = TypedDict("Root", {
    "first-name": str,
    "class": list[Any],  # Values of several types in the sample.
    "ok": Any,  # No value in the sample to tell this type from.
})
`);
  });

  it('writes an empty class and a primitive root', () => {
    expect(emit('{}')).toBe(
      'from pydantic import BaseModel\n\n\nclass Root(BaseModel):\n    pass\n',
    );
    expect(emit('"x"')).toBe('Root = str\n');
    expect(emit('{"a": "x"}', { style: 'typeddict', version: '3.9' })).toContain('    a: str\n');
  });

  it('keeps every integer an int and writes nullable values', () => {
    const code = emit('{"huge": 123456789012345678901234567890, "n": [1, null], "s": null}', {
      style: 'dataclass',
    });
    expect(code).toContain('    huge: int\n');
    expect(code).toContain('    n: list[int | None]\n');
    expect(emit('{"s": [null, "x"]}', { style: 'typeddict' })).toContain('    s: list[str | None]');
    expect(emit('{"s": [null, "x"]}', { style: 'typeddict', version: '3.9' })).toContain(
      '    s: List[Optional[str]]',
    );
  });

  it('adds the future import for a model whose shapes refer to themselves', () => {
    const node: { name: string; fields: Field[] } = { name: 'Node', fields: [] };
    node.fields.push({
      key: 'children',
      type: { kind: 'array', item: { kind: 'object', shape: node } },
      optional: false,
    });
    const model: TypeModel = {
      root: { kind: 'object', shape: node },
      shapes: [node],
      enums: [],
      rootName: 'Node',
    };
    const [file] = new PythonEmitter().emitFiles(model, PYTHON_DEFAULTS);
    expect(file).toEqual({
      name: 'node.py',
      content: `from __future__ import annotations

from pydantic import BaseModel


class Node(BaseModel):
    children: list[Node]
`,
    });
  });

  it('keeps the names that Pydantic and Python use', () => {
    const code = emit('{"json": 1, "class": 2, "str": 3, "model_config": 4}');
    expect(code).toContain('    json_: int = Field(alias="json")');
    expect(code).toContain('    class_: int = Field(alias="class")');
    expect(code).toContain('    str_: int = Field(alias="str")');
    expect(code).toContain('    field_model_config: int = Field(alias="model_config")');
  });

  it('turns hostile keys into valid fields and escapes their JSON names', () => {
    const keys = [
      '*/',
      '"',
      '\\',
      '\n',
      '\r',
      'a\u2028b',
      'a\u202eb',
      'a\u2066b',
      'a\u200bb',
      '${x}',
      '`',
      '__proto__',
      '',
      'x'.repeat(10_000),
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key, index) => [key, index])));
    for (const style of ['pydantic', 'dataclass', 'typeddict'] as const) {
      const code = emit(json, { style });
      expect(code).toMatch(/^[\n\x20-\x7e]*$/);
      expect(code).toContain('"a\\u202eb"');
      expect(code).toContain('"\\""');
      expect(code).toContain('"\\n"');
    }
    const code = emit(json);
    const names = [...code.matchAll(/^ {4}(\S+): int/gm)].map((match) => match[1] ?? '');
    expect(names).toHaveLength(keys.length);
    for (const name of names) expect(name).toMatch(/^[a-z_][a-z0-9_]*$/);
    expect(new Set(names).size).toBe(names.length);
  });

  it('renames the keys Pydantic keeps for itself (model_*), through an alias', () => {
    const code = emit('{"model_name": "a", "model_config": 1}');
    expect(code).toContain('    field_model_name: str = Field(alias="model_name")');
    expect(code).toContain('    field_model_config: int = Field(alias="model_config")');
    expect(code).not.toMatch(/^ {4}model_/m);
    expect(emit('{"model_name": "a"}', { style: 'dataclass' })).toContain('    model_name: str');
  });
});
