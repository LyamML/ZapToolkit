import { describe, expect, it } from 'vitest';

import { CSHARP_DEFAULTS, CSharpEmitter } from './CSharpEmitter';
import { enumMembers } from './EnumNaming';
import { GO_DEFAULTS, GoEmitter } from './GoEmitter';
import { JAVA_DEFAULTS, JavaEmitter } from './JavaEmitter';
import { JsonSchemaEmitter } from './JsonSchemaEmitter';
import { KOTLIN_DEFAULTS, KotlinEmitter } from './KotlinEmitter';
import { PYTHON_DEFAULTS, PythonEmitter } from './PythonEmitter';
import { field, nullable, object, openShape, orderModel } from './testModels';
import type { TypeModel } from './TypeModel';
import { TYPESCRIPT_DEFAULTS, TypeScriptEmitter } from './TypeScriptEmitter';
import { ZOD_DEFAULTS, ZodEmitter } from './ZodEmitter';

function only(files: readonly { content: string }[]): string {
  return files.map((file) => file.content).join('\n');
}

/** A node that holds the next one by value: Go needs a pointer, whatever the options. */
function chainModel(): TypeModel {
  const node = openShape('Node');
  node.fields.push(field('next', object(node), { optional: true }));
  return { root: object(node), shapes: [node], enums: [], rootName: 'Node' };
}

describe('enumMembers', () => {
  it('spells values as constants or in PascalCase', () => {
    expect(enumMembers(['in progress', 'PAID', 'paid', '1st', '', '*'], 'constant')).toEqual([
      'IN_PROGRESS',
      'PAID',
      'PAID2',
      'VALUE_1ST',
      'VALUE',
      'VALUE2',
    ]);
    expect(enumMembers(['in progress', 'PAID', '2x'], 'pascal')).toEqual([
      'InProgress',
      'Paid',
      'Value2x',
    ]);
  });

  it('keeps a reserved name apart', () => {
    expect(enumMembers(['class'], 'pascal', new Set(['Class']))).toEqual(['Class_']);
  });
});

describe('TypeScript from a model read from code', () => {
  const code = new TypeScriptEmitter().emit(orderModel(), TYPESCRIPT_DEFAULTS);

  it('writes an enum as a union of literals and a missing type with its note', () => {
    expect(code).toContain('export type Status = "PENDING" | "PAID" | "in progress";');
    expect(code).toContain(
      '  /** "Address" not found in the input. */\n  address: unknown;\n  left?: Left;',
    );
  });

  it('refers to shapes by name, cycles included', () => {
    expect(code).toContain('  parent: Order | null;');
    expect(code).toContain('export interface Right {\n  left: Left | null;\n}');
  });
});

describe('JSON Schema from a model read from code', () => {
  it('puts the shapes of a cycle in $defs and writes enums in place', () => {
    const schema = JSON.parse(new JsonSchemaEmitter().emit(orderModel())) as {
      $ref: string;
      $defs: Record<string, { properties: Record<string, unknown> }>;
    };
    expect(schema.$ref).toBe('#/$defs/Order');
    const order = schema.$defs['Order']?.properties;
    expect(order?.['status']).toEqual({ type: 'string', enum: ['PENDING', 'PAID', 'in progress'] });
    expect(order?.['parent']).toEqual({ anyOf: [{ $ref: '#/$defs/Order' }, { type: 'null' }] });
    expect(order?.['address']).toEqual({});
  });
});

describe('Zod from a model read from code', () => {
  const code = only(new ZodEmitter().emitFiles(orderModel(), ZOD_DEFAULTS));

  it('declares enums first and reaches the shapes not declared yet through getters', () => {
    expect(code.indexOf('StatusSchema = z.enum(["PENDING", "PAID", "in progress"]);')).toBe(
      code.indexOf('export const ') + 'export const '.length,
    );
    expect(code).toContain('  get parent() {\n    return OrderSchema.nullable();\n  },');
    expect(code).toContain('  get left() {\n    return LeftSchema.nullable();\n  },');
    expect(code).toContain('  right: RightSchema,');
    expect(code).toContain('  status: StatusSchema,');
    expect(code).toContain('  address: z.unknown(), // "Address" not found in the input.');
  });

  it('checks short and byte integers as integers', () => {
    expect(code).toContain('  quantity: z.number().int(),');
    expect(code).toContain('  flag: z.number().int(),');
    expect(code).toContain('  id: z.number(),');
  });

  it('writes a getter for a hostile key in its safe form', () => {
    const node = openShape('Node');
    node.fields.push(field('__proto__', object(node), { optional: true }));
    const text = only(
      new ZodEmitter().emitFiles(
        { root: object(node), shapes: [node], enums: [], rootName: 'Node' },
        ZOD_DEFAULTS,
      ),
    );
    expect(text).toContain('  get ["__proto__"]() {\n    return NodeSchema.optional();\n  },');
  });
});

describe('Go from a model read from code', () => {
  const code = only(new GoEmitter().emitFiles(orderModel(), GO_DEFAULTS));

  it('writes enums as string types and their constants', () => {
    expect(code).toContain(
      'type Status string\n\nconst (\n\tStatusPending    Status = "PENDING"\n' +
        '\tStatusPaid       Status = "PAID"\n\tStatusInProgress Status = "in progress"\n)\n',
    );
    expect(code).toContain('\tStatus        Status    `json:"status"`');
  });

  it('keeps the sizes of numbers', () => {
    expect(code).toContain('\tQuantity  int16   `json:"quantity"`');
    expect(code).toContain('\tRatio     float32 `json:"ratio"`');
    expect(code).toContain('\tFlag      int8    `json:"flag"`');
    expect(code).toContain('\tUnitPrice float64 `json:"unitPrice"`');
  });

  it('gives a pointer to a field that closes a loop of structs', () => {
    expect(code).toContain('\tRight *Right `json:"right"`');
    expect(code).toContain('\tLeft *Left `json:"left"`');
    expect(code).toContain('\tLeft          Left      `json:"left,omitempty"`');
    const chain = only(
      new GoEmitter().emitFiles(chainModel(), { ...GO_DEFAULTS, pointers: false }),
    );
    expect(chain).toContain('\tNext *Node `json:"next,omitempty"`');
  });
});

describe('Java from a model read from code', () => {
  it('nests the enums in the main class, constants annotated when renamed', () => {
    const code = only(new JavaEmitter().emitFiles(orderModel(), JAVA_DEFAULTS));
    expect(code).toContain(
      '    public enum Status {\n        PENDING,\n        PAID,\n' +
        '        @JsonProperty("in progress") IN_PROGRESS\n    }\n}',
    );
    expect(code).toContain('        private short quantity;');
    expect(code).toContain('        private BigDecimal unitPrice;');
    expect(code).toContain('        private float ratio;');
    expect(code).toContain('        private byte flag;');
    expect(code).toContain('    private Order parent;');
  });

  it('writes each enum in a file of its own, with Gson names', () => {
    const files = new JavaEmitter().emitFiles(orderModel(), {
      ...JAVA_DEFAULTS,
      files: 'separate',
      annotations: 'gson',
    });
    expect(files.map((file) => file.name)).toEqual([
      'Order.java',
      'Line.java',
      'Left.java',
      'Right.java',
      'Status.java',
    ]);
    expect(files[4]?.content).toBe(
      'import com.google.gson.annotations.SerializedName;\n\npublic enum Status {\n    PENDING,\n' +
        '    PAID,\n    @SerializedName("in progress") IN_PROGRESS\n}\n',
    );
  });

  it('boxes the small numbers that may be missing and compares floats as floats', () => {
    const line = openShape('Line');
    line.fields.push(
      field('quantity', { kind: 'integer', range: 'int16' }, { optional: true }),
      field('ratio', { kind: 'number', precision: 'single' }),
      field('flag', nullable({ kind: 'integer', range: 'int8' })),
    );
    const code = only(
      new JavaEmitter().emitFiles(
        { root: object(line), shapes: [line], enums: [], rootName: 'Line' },
        { ...JAVA_DEFAULTS, objectMethods: true },
      ),
    );
    expect(code).toContain('    private Short quantity;');
    expect(code).toContain('    private Byte flag;');
    expect(code).toContain('Float.compare(this.ratio, other.ratio) == 0');
  });
});

describe('Kotlin from a model read from code', () => {
  it('writes serializable enum classes with their JSON names', () => {
    const code = only(new KotlinEmitter().emitFiles(orderModel(), KOTLIN_DEFAULTS));
    expect(code).toContain(
      '@Serializable\nenum class Status {\n    PENDING,\n    PAID,\n' +
        '    @SerialName("in progress") IN_PROGRESS\n}\n',
    );
    expect(code).toContain('    val quantity: Short,');
    expect(code).toContain('    val flag: Byte,');
    expect(code).toContain('    val ratio: Float,');
    expect(code).toContain(
      '    val unitPrice: JsonPrimitive, // An exact decimal: kept as its JSON value.',
    );
  });

  it('writes BigDecimal for the libraries that read it, and Moshi names', () => {
    const code = only(
      new KotlinEmitter().emitFiles(orderModel(), { ...KOTLIN_DEFAULTS, library: 'moshi' }),
    );
    expect(code).toContain('    val unitPrice: BigDecimal,');
    expect(code).toContain('import java.math.BigDecimal');
    expect(code).toContain('enum class Status {\n    PENDING,');
    expect(code).toContain('    @Json(name = "in progress") IN_PROGRESS\n}');
  });
});

describe('C# from a model read from code', () => {
  it('writes enums as text, members in PascalCase with their JSON values', () => {
    const code = only(new CSharpEmitter().emitFiles(orderModel(), CSHARP_DEFAULTS));
    expect(code).toContain(
      '[JsonConverter(typeof(JsonStringEnumConverter))]\npublic enum Status\n{\n' +
        '    [JsonStringEnumMemberName("PENDING")]\n    Pending,',
    );
    expect(code).toContain('    public Status Status { get; set; }');
    expect(code).toContain('    public short Quantity { get; set; }');
    expect(code).toContain('    public decimal UnitPrice { get; set; }');
    expect(code).toContain('    public float Ratio { get; set; }');
    expect(code).toContain('    public sbyte Flag { get; set; }');
  });

  it('marks a nullable enum as a nullable value type', () => {
    const model = orderModel();
    const holder = openShape('Holder');
    const status = model.enums[0];
    if (status === undefined) throw new Error('no enum');
    holder.fields.push(field('status', nullable({ kind: 'enum', enumeration: status })));
    const code = only(
      new CSharpEmitter().emitFiles(
        { root: object(holder), shapes: [holder], enums: [status], rootName: 'Holder' },
        { ...CSHARP_DEFAULTS, serializer: 'none' },
      ),
    );
    expect(code).toContain('    public Status? Status { get; set; }');
    expect(code).toContain('public enum Status\n{\n    Pending,\n    Paid,\n    InProgress,\n}');
  });

  it('gives each enum its own file, with Newtonsoft attributes', () => {
    const files = new CSharpEmitter().emitFiles(orderModel(), {
      ...CSHARP_DEFAULTS,
      files: 'separate',
      serializer: 'newtonsoft',
    });
    const status = files.find((file) => file.name === 'Status.cs')?.content ?? '';
    expect(status).toContain('using Newtonsoft.Json.Converters;');
    expect(status).toContain('using System.Runtime.Serialization;');
    expect(status).toContain('[JsonConverter(typeof(StringEnumConverter))]');
    expect(status).toContain('    [EnumMember(Value = "in progress")]\n    InProgress,');
  });
});

describe('Python from a model read from code', () => {
  it('writes text enums first and exact decimals for Pydantic', () => {
    const code = only(new PythonEmitter().emitFiles(orderModel(), PYTHON_DEFAULTS));
    expect(code).toContain(
      'class Status(str, Enum):\n    PENDING = "PENDING"\n    PAID = "PAID"\n' +
        '    IN_PROGRESS = "in progress"\n',
    );
    expect(code.indexOf('class Status')).toBeLessThan(code.indexOf('class Line'));
    expect(code).toContain('from decimal import Decimal');
    expect(code).toContain('    unit_price: Decimal = Field(alias="unitPrice")');
    expect(code).toContain('    status: Status');
    expect(code).toContain('from __future__ import annotations');
  });

  it('keeps floats for dataclasses', () => {
    const code = only(
      new PythonEmitter().emitFiles(orderModel(), { ...PYTHON_DEFAULTS, style: 'dataclass' }),
    );
    expect(code).toContain('    unit_price: float = field(metadata={"json": "unitPrice"})');
  });
});
