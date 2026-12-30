import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {addDaysISO} from '../src/date.js';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

const getLocalToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

test('GET /api/bookings?owner=... lọc đúng chủ sở hữu, đủ trường và đúng thứ tự', async () => {
  await app.book({
    roomId: 2, owner: 'Linh', title: 'Lịch muộn', date: '2099-07-10', startTime: '14:00', endTime: '15:00',
  });
  await app.book({
    roomId: 1, owner: 'Khánh', title: 'Lịch người khác', date: '2099-07-08', startTime: '08:00', endTime: '09:00',
  });
  const sameSlotFirst = await app.book({
    roomId: 1, owner: 'Linh', title: 'Trùng giờ phòng 1', date: '2099-07-08', startTime: '09:00', endTime: '10:00',
  });
  const sameSlotSecond = await app.book({
    roomId: 3, owner: 'Linh', title: 'Trùng giờ phòng 3', date: '2099-07-08', startTime: '09:00', endTime: '10:00',
  });
  await app.book({
    roomId: 1, owner: 'Linh', title: 'Lịch sớm nhất', date: '2099-07-08', startTime: '07:00', endTime: '08:00',
  });
  assert.equal(sameSlotFirst.status, 201);
  assert.equal(sameSlotSecond.status, 201);

  const response = await app.api('/api/bookings?owner=Linh');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 4);
  assert.ok(response.body.every((item) => item.owner === 'Linh'));
  assert.deepEqual(
    response.body.map((item) => item.title),
    ['Lịch sớm nhất', 'Trùng giờ phòng 1', 'Trùng giờ phòng 3', 'Lịch muộn'],
  );

  const first = response.body[0];
  assert.deepEqual(Object.keys(first).sort(), [
    'date', 'endTime', 'id', 'owner', 'roomId', 'roomName', 'seriesId', 'startTime', 'status', 'title',
  ]);
  assert.equal(typeof first.id, 'number');
  assert.equal(first.roomId, 1);
  assert.equal(first.roomName, 'Phòng Sen');
  assert.equal(first.owner, 'Linh');
  assert.equal(first.date, '2099-07-08');
  assert.equal(first.startTime, '07:00');
  assert.equal(first.endTime, '08:00');
  assert.equal(first.status, 'booked');
  assert.equal(first.seriesId, null);
  assert.ok(response.body[1].id < response.body[2].id);
});

test('POST /api/bookings lặp với skipConflicts: true bỏ qua tuần trùng và tạo cùng seriesId', async () => {
  assert.equal((await app.book({date: '2099-08-10', title: 'Chặn tuần 2'})).status, 201);

  const response = await app.book({
    date: '2099-08-03',
    title: 'Lặp bỏ qua trùng',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.createdCount, 2);
  assert.equal(typeof response.body.seriesId, 'string');
  assert.ok(response.body.seriesId.length > 0);
  assert.deepEqual(response.body.dates, ['2099-08-03', '2099-08-17']);

  const saved = (await app.listBookings()).filter((item) => item.title === 'Lặp bỏ qua trùng');
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.map((item) => item.date), ['2099-08-03', '2099-08-17']);
  assert.ok(saved.every((item) => item.seriesId === response.body.seriesId && item.status === 'booked'));
});

test('POST /api/bookings lặp trùng toàn bộ tuần trả 409 kể cả khi skipConflicts: true', async () => {
  assert.equal((await app.book({date: '2099-08-24', title: 'Chặn hết 1'})).status, 201);
  assert.equal((await app.book({date: '2099-08-31', title: 'Chặn hết 2'})).status, 201);

  const response = await app.book({
    date: '2099-08-24',
    title: 'Trùng toàn bộ',
    repeatWeekly: true,
    weeks: 2,
    skipConflicts: true,
  });

  assert.equal(response.status, 409);
  assert.deepEqual(response.body, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
  assert.equal((await app.listBookings()).filter((item) => item.title === 'Trùng toàn bộ').length, 0);
});

test('POST /api/bookings từ chối số tuần lặp không hợp lệ và cho phép đặt đè lịch đã hủy', async () => {
  for (const weeks of [1, 13, 2.5]) {
    const invalid = await app.book({
      date: '2099-09-01',
      title: `Tuần sai ${weeks}`,
      repeatWeekly: true,
      weeks,
    });
    assert.equal(invalid.status, 400);
    assert.deepEqual(invalid.body, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
  }

  assert.equal((await app.book({date: '2099-09-08', title: 'Lịch sẽ bị hủy'})).status, 201);
  const cancelledTarget = (await app.listBookings()).find((item) => item.title === 'Lịch sẽ bị hủy');
  assert.equal((await app.api(`/api/bookings/${cancelledTarget.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const rebooked = await app.book({date: '2099-09-08', title: 'Đặt lại chỗ đã hủy'});
  assert.equal(rebooked.status, 201);
  assert.deepEqual(rebooked.body, {ok: true});
  const saved = (await app.listBookings()).find((item) => item.title === 'Đặt lại chỗ đã hủy');
  assert.equal(saved.status, 'booked');
});

test('PATCH /api/bookings/:id/cancel scope following từ buổi 2 chỉ hủy buổi 2 và 3', async () => {
  const created = await app.book({
    date: '2099-10-05',
    title: 'Chuỗi 3 buổi',
    repeatWeekly: true,
    weeks: 3,
  });
  assert.equal(created.status, 201);

  const items = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  assert.equal(items.length, 3);
  const [first, second, third] = items;

  const cancelRes = await app.api(`/api/bookings/${second.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body, {
    ok: true,
    id: second.id,
    status: 'cancelled',
    cancelledIds: [second.id, third.id],
  });

  const afterItems = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  assert.deepEqual(
    afterItems.map((item) => item.status),
    ['booked', 'cancelled', 'cancelled'],
  );
  assert.equal(afterItems[0].id, first.id);
});

test('PATCH /api/bookings/:id/cancel scope following trên chuỗi hỗn hợp giữ buổi quá khứ và hủy buổi tương lai', async () => {
  const today = getLocalToday();
  const pastDate = addDaysISO(today, -7);
  const futureDate = addDaysISO(today, 7);

  // Chặn riêng ngày today để chuỗi lặp 3 tuần chỉ chứa đúng 2 buổi: today - 7 và today + 7
  assert.equal((await app.book({roomId: 2, date: today, title: 'Chặn ngày hôm nay'})).status, 201);

  const created = await app.book({
    roomId: 2,
    date: pastDate,
    title: 'Chuỗi hỗn hợp',
    repeatWeekly: true,
    weeks: 3,
    skipConflicts: true,
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.dates, [pastDate, futureDate]);

  const items = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  assert.equal(items.length, 2);
  const [pastItem, futureItem] = items;

  const cancelRes = await app.api(`/api/bookings/${pastItem.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body, {
    ok: true,
    id: pastItem.id,
    status: 'cancelled',
    cancelledIds: [futureItem.id],
  });

  const afterItems = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  assert.equal(afterItems[0].status, 'booked');
  assert.equal(afterItems[1].status, 'cancelled');
});

test('POST /api/bookings/:id/cancel không có body mặc định hủy đơn lẻ (single)', async () => {
  const created = await app.book({
    date: '2099-10-26',
    title: 'Chuỗi hủy POST không body',
    repeatWeekly: true,
    weeks: 2,
  });
  assert.equal(created.status, 201);

  const items = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  const [first, second] = items;

  const cancelRes = await app.api(`/api/bookings/${first.id}/cancel`, 'POST');
  assert.equal(cancelRes.status, 200);
  assert.deepEqual(cancelRes.body, {
    ok: true,
    id: first.id,
    status: 'cancelled',
    cancelledIds: [first.id],
  });

  const afterItems = (await app.listBookings()).filter((item) => item.seriesId === created.body.seriesId);
  assert.equal(afterItems[0].id, first.id);
  assert.equal(afterItems[0].status, 'cancelled');
  assert.equal(afterItems[1].id, second.id);
  assert.equal(afterItems[1].status, 'booked');
});

test('GET /api/rooms?date=... trả bookedSlots tăng dần theo startTime và bỏ qua lịch đã hủy', async () => {
  const targetDate = '2099-11-15';
  assert.equal((await app.book({roomId: 1, date: targetDate, startTime: '14:00', endTime: '15:00', title: 'Slot chiều'})).status, 201);
  assert.equal((await app.book({roomId: 1, date: targetDate, startTime: '11:00', endTime: '12:00', title: 'Slot sẽ hủy'})).status, 201);
  assert.equal((await app.book({roomId: 1, date: targetDate, startTime: '09:00', endTime: '10:00', title: 'Slot sáng'})).status, 201);
  assert.equal((await app.book({roomId: 2, date: targetDate, startTime: '13:00', endTime: '14:00', title: 'Phòng 2'})).status, 201);

  const toCancel = (await app.listBookings()).find((item) => item.title === 'Slot sẽ hủy');
  assert.equal((await app.api(`/api/bookings/${toCancel.id}/cancel`, 'PATCH', {scope: 'single'})).status, 200);

  const roomsRes = await app.api(`/api/rooms?date=${targetDate}`);
  assert.equal(roomsRes.status, 200);
  assert.deepEqual(roomsRes.body.map((room) => room.id), [1, 2, 3]);

  const [room1, room2, room3] = roomsRes.body;
  assert.deepEqual(room1.bookedSlots, [
    {startTime: '09:00', endTime: '10:00'},
    {startTime: '14:00', endTime: '15:00'},
  ]);
  assert.deepEqual(room2.bookedSlots, [{startTime: '13:00', endTime: '14:00'}]);
  assert.deepEqual(room3.bookedSlots, []);
});
