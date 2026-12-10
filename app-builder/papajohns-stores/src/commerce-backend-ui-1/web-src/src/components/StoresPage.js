/*
 * "Papa John's > Pizzerías" screen in the Commerce admin: list, add, edit, delete and
 * open/pause pizzerías. Pausing one changes the delivery coverage on the storefront right away.
 */
import { useEffect, useState } from 'react';
import {
  ActionButton, Button, ButtonGroup, Cell, Column, Content, Dialog, DialogContainer, Divider,
  Flex, Form, Heading, InlineAlert, NumberField, ProgressCircle, Row, StatusLight, Switch,
  TableBody, TableHeader, TableView, Text, TextField, View,
} from '@adobe/react-spectrum';
import { attach } from '@adobe/uix-guest';
import { extensionId } from './Constants';
import { callAction } from '../utils';
import { LocationPicker, StoresOverviewMap } from './StoreMaps';

const EMPTY = {
  name: "Papa John's ", address: '', comuna: '', phone: '', hours: '12:00 - 23:30',
  lat: -33.44, lng: -70.65, radiusKm: 3, etaMinutes: 30, deliveryFee: 2.99, open: true,
};

const money = (v) => `$${Number(v || 0).toFixed(2)}`;

function StoreDialog({
  store, onClose, onSave, search,
}) {
  const [form, setForm] = useState({ ...EMPTY, ...store });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const patch = (values) => setForm((f) => ({ ...f, ...values }));
  // a found address fills the address and comuna fields
  const place = (s) => setForm((f) => ({
    ...f,
    address: s.street || s.label || f.address,
    comuna: s.comuna || f.comuna,
  }));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave({ ...form, originalId: store?.id });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog size="L">
      <Heading>{store?.id ? 'Editar pizzería' : 'Nueva pizzería'}</Heading>
      <Divider />
      <Content>
        {error && <InlineAlert variant="negative" marginBottom="size-200"><Content>{error}</Content></InlineAlert>}
        <Form onSubmit={(e) => { e.preventDefault(); save(); }}>
          <TextField label="Nombre" value={form.name} onChange={set('name')} isRequired autoFocus />
          <TextField label="Dirección" value={form.address} onChange={set('address')} />
          <Flex gap="size-200">
            <TextField label="Comuna" value={form.comuna} onChange={set('comuna')} flex />
            <TextField label="Teléfono" value={form.phone} onChange={set('phone')} flex />
          </Flex>
          <TextField label="Horario" value={form.hours} onChange={set('hours')} />
          <LocationPicker value={form} onChange={patch} onPlace={place} search={search} />
          <Flex gap="size-200">
            <NumberField label="Radio de entrega (km, si no hay área)" value={form.radiusKm} onChange={set('radiusKm')} minValue={0.5} step={0.5} flex />
            <NumberField label="Tiempo estimado (min)" value={form.etaMinutes} onChange={set('etaMinutes')} minValue={0} step={5} flex />
            <NumberField label="Costo de despacho (USD)" value={form.deliveryFee} onChange={set('deliveryFee')} minValue={0} step={0.5} formatOptions={{ minimumFractionDigits: 2 }} flex />
          </Flex>
          <Switch isSelected={form.open} onChange={set('open')}>Abierta (recibe pedidos)</Switch>
        </Form>
      </Content>
      <ButtonGroup>
        <Button variant="secondary" onPress={onClose} isDisabled={saving}>Cancelar</Button>
        <Button variant="accent" onPress={save} isPending={saving}>Guardar</Button>
      </ButtonGroup>
    </Dialog>
  );
}

export default function StoresPage({ ims: initialIms }) {
  const [ims, setIms] = useState(initialIms || {});
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const run = async (payload) => {
    const res = await callAction(ims, 'stores', payload);
    setStores(res.stores || []);
    return res;
  };

  useEffect(() => {
    (async () => {
      try {
        let current = ims;
        if (!current.token) {
          // inside the Commerce admin the token comes from the Admin UI SDK shared context
          const connection = await attach({ id: extensionId });
          current = {
            token: connection?.sharedContext?.get('imsToken'),
            org: connection?.sharedContext?.get('imsOrgId'),
          };
          setIms(current);
        }
        const res = await callAction(current, 'stores', { operation: 'list' });
        setStores(res.stores || []);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async (store, open) => {
    setStores((list) => list.map((s) => (s.id === store.id ? { ...s, open } : s)));
    try {
      await run({ operation: 'toggle', id: store.id, open });
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async (store) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`¿Eliminar ${store.name}?`)) return;
    try {
      await run({ operation: 'delete', id: store.id });
    } catch (e) {
      setError(e.message);
    }
  };

  if (loading) {
    return (
      <Flex alignItems="center" justifyContent="center" height="50vh">
        <ProgressCircle size="L" aria-label="Cargando…" isIndeterminate />
      </Flex>
    );
  }

  const openCount = stores.filter((s) => s.open !== false).length;

  return (
    <View padding="size-300">
      <Flex justifyContent="space-between" alignItems="center" marginBottom="size-200">
        <View>
          <Heading level={1} margin={0}>Pizzerías</Heading>
          <Text>
            {`${stores.length} pizzerías · ${openCount} abiertas. La cobertura de delivery del sitio usa estos datos al instante.`}
          </Text>
        </View>
        <Button variant="accent" onPress={() => setEditing({})}>Agregar pizzería</Button>
      </Flex>

      {error && (
        <InlineAlert variant="negative" marginBottom="size-200">
          <Heading>Error</Heading>
          <Content>{error}</Content>
        </InlineAlert>
      )}

      <View marginBottom="size-300">
        <StoresOverviewMap stores={stores} onSelect={(s) => setEditing(s)} />
      </View>

      <TableView aria-label="Pizzerías" density="spacious" overflowMode="wrap">
        <TableHeader>
          <Column key="name" width="2fr">Pizzería</Column>
          <Column key="comuna">Comuna</Column>
          <Column key="radius" align="end">Entrega</Column>
          <Column key="eta" align="end">Tiempo</Column>
          <Column key="fee" align="end">Despacho</Column>
          <Column key="status">Estado</Column>
          <Column key="actions" align="end">Acciones</Column>
        </TableHeader>
        <TableBody items={stores}>
          {(s) => (
            <Row key={s.id}>
              <Cell>
                <Flex direction="column">
                  <Text><strong>{s.name}</strong></Text>
                  <Text>{s.address}</Text>
                </Flex>
              </Cell>
              <Cell>{s.comuna}</Cell>
              <Cell>{Array.isArray(s.area) && s.area.length >= 3 ? 'Área dibujada' : `${s.radiusKm} km`}</Cell>
              <Cell>{`${s.etaMinutes} min`}</Cell>
              <Cell>{money(s.deliveryFee)}</Cell>
              <Cell>
                <Flex alignItems="center" gap="size-100">
                  <Switch isSelected={s.open !== false} onChange={(open) => toggle(s, open)} aria-label={`${s.name} abierta`} />
                  <StatusLight variant={s.open !== false ? 'positive' : 'neutral'}>
                    {s.open !== false ? 'Abierta' : 'Pausada'}
                  </StatusLight>
                </Flex>
              </Cell>
              <Cell>
                <Flex gap="size-100" justifyContent="end">
                  <ActionButton onPress={() => setEditing(s)}>Editar</ActionButton>
                  <ActionButton onPress={() => remove(s)}>Eliminar</ActionButton>
                </Flex>
              </Cell>
            </Row>
          )}
        </TableBody>
      </TableView>

      <DialogContainer onDismiss={() => setEditing(null)}>
        {editing && (
          <StoreDialog
            store={editing}
            onClose={() => setEditing(null)}
            onSave={(store) => run({ operation: 'save', store })}
            search={async (q) => (await callAction(ims, 'geocode', { q })).suggestions || []}
          />
        )}
      </DialogContainer>
    </View>
  );
}
